// send-push — Web Push sender for Vertex.
// Pure WebCrypto implementation (VAPID ES256 + aes128gcm RFC 8291/8188/8292),
// no npm dependencies. Secrets: VAPID_PRIVATE_KEY, VAPID_PUBLIC_KEY,
// SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY (auto-provided).
//
// POST /functions/v1/send-push
//   Authorization: Bearer <user JWT>   (verified)  — or service_role key
//   { "user_ids": ["uuid", ...], "broadcast": false,
//     "title": "...", "body": "...", "url": "/chat/slug", "tag": "optional" }

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const VAPID_PRIVATE_KEY = Deno.env.get("VAPID_PRIVATE_KEY")!;
const VAPID_PUBLIC_KEY = Deno.env.get("VAPID_PUBLIC_KEY")!;
const VAPID_SUBJECT = Deno.env.get("VAPID_SUBJECT") ?? "mailto:admin@vertex.app";

const te = new TextEncoder();

function b64uDecode(s: string): Uint8Array {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function b64uEncode(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const len = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(len);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

async function hmacSha256(key: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey(
    "raw",
    key as BufferSource,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, data as BufferSource));
}

/* ------------------------- aes128gcm payload ------------------------ */

async function encryptPayload(
  payload: Uint8Array,
  uaPublic: Uint8Array, // subscriber p256dh (65B uncompressed point)
  authSecret: Uint8Array, // subscriber auth secret
): Promise<Uint8Array> {
  // Ephemeral ECDH keypair (sender side).
  const asKeys = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveBits"],
  );
  const asPublic = new Uint8Array(
    await crypto.subtle.exportKey("raw", asKeys.publicKey),
  );

  const uaKey = await crypto.subtle.importKey(
    "raw",
    uaPublic as BufferSource,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    [],
  );
  const ecdhSecret = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: "ECDH", public: uaKey },
      asKeys.privateKey,
      256,
    ),
  );

  // RFC 8291 §3.3/3.4 key schedule.
  const prkKey = await hmacSha256(authSecret, ecdhSecret);
  const keyInfo = concat(
    te.encode("WebPush: info"),
    new Uint8Array([0]),
    uaPublic,
    asPublic,
  );
  const ikm = await hmacSha256(prkKey, keyInfo);
  const prk = await hmacSha256(authSecret, ikm);
  const cek = (await hmacSha256(
    prk,
    concat(te.encode("Content-Encoding: aes128gcm"), new Uint8Array([0, 1])),
  )).slice(0, 16);
  const nonce = (await hmacSha256(
    prk,
    concat(te.encode("Content-Encoding: nonce"), new Uint8Array([0, 1])),
  )).slice(0, 12);

  // aes128gcm body: salt | rs | idlen | keyid | ciphertext(+tag).
  // Plaintext = payload || 0x02 (final-record delimiter, RFC 8188).
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const rs = new Uint8Array(4);
  new DataView(rs.buffer).setUint32(0, 4096);
  const plain = concat(payload, new Uint8Array([2]));

  const aesKey = await crypto.subtle.importKey(
    "raw",
    cek as BufferSource,
    { name: "AES-GCM" },
    false,
    ["encrypt"],
  );
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv: nonce as BufferSource },
      aesKey,
      plain as BufferSource,
    ),
  );

  const idlen = new Uint8Array([asPublic.length]);
  return concat(salt, rs, idlen, asPublic, ciphertext);
}

/* ------------------------------ VAPID ------------------------------- */

function derToRawSig(der: Uint8Array): Uint8Array {
  // ECDSA-Sig-Value ::= SEQUENCE { r INTEGER, s INTEGER }
  let i = 2; // skip 0x30 + len (short/long form handled below)
  if (der[1] & 0x80) i = 2 + (der[1] & 0x7f);
  const readInt = () => {
    i++; // 0x02
    let len = der[i++];
    if (len & 0x80) {
      const n = len & 0x7f;
      len = 0;
      for (let j = 0; j < n; j++) len = (len << 8) | der[i++];
    }
    let v = der.slice(i, i + len);
    i += len;
    if (v[0] === 0) v = v.slice(1);
    const out = new Uint8Array(32);
    out.set(v, 32 - v.length);
    return out;
  };
  const r = readInt();
  const s = readInt();
  return concat(r, s);
}

let vapidKeyPromise: Promise<CryptoKey> | null = null;
function getVapidKey(): Promise<CryptoKey> {
  vapidKeyPromise ??= (async () => {
    const pub = b64uDecode(VAPID_PUBLIC_KEY);
    const d = b64uDecode(VAPID_PRIVATE_KEY);
    const x = pub.slice(1, 33);
    const y = pub.slice(33, 65);
    return crypto.subtle.importKey(
      "jwk",
      {
        kty: "EC",
        crv: "P-256",
        d: b64uEncode(d),
        x: b64uEncode(x),
        y: b64uEncode(y),
      },
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["sign"],
    );
  })();
  return vapidKeyPromise;
}

async function vapidJwt(audience: string): Promise<string> {
  const enc = (o: unknown) => b64uEncode(te.encode(JSON.stringify(o)));
  const input = `${enc({ typ: "JWT", alg: "ES256" })}.${enc({
    aud: audience,
    exp: Math.floor(Date.now() / 1000) + 12 * 3600,
    sub: VAPID_SUBJECT,
  })}`;
  const sig = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    await getVapidKey(),
    te.encode(input) as BufferSource,
  );
  return `${input}.${b64uEncode(derToRawSig(new Uint8Array(sig)))}`;
}

/* ------------------------------ send -------------------------------- */

async function sendOne(
  sub: { endpoint: string; p256dh: string; auth: string },
  payload: Uint8Array,
): Promise<number> {
  const body = await encryptPayload(
    payload,
    b64uDecode(sub.p256dh),
    b64uDecode(sub.auth),
  );
  const audience = new URL(sub.endpoint).origin;
  const jwt = await vapidJwt(audience);
  const res = await fetch(sub.endpoint, {
    method: "POST",
    headers: {
      TTL: "2419200",
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      Authorization: `vapid t=${jwt}, k=${VAPID_PUBLIC_KEY}`,
      "Content-Length": String(body.length),
    },
    body: body as unknown as BodyInit,
  });
  return res.status;
}

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "method_not_allowed" }), {
      status: 405,
      headers: { ...CORS, "Content-Type": "application/json" },
    });
  }

  try {
    // --- auth: user JWT (verified) or the service role key itself ---
    const authHeader = req.headers.get("Authorization") ?? "";
    const token = authHeader.replace(/^Bearer\s+/i, "");
    let authorized = token === SERVICE_ROLE_KEY;
    if (!authorized && token) {
      const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        global: { headers: { Authorization: authHeader } },
        auth: { persistSession: false },
      });
      const { data } = await userClient.auth.getUser(token);
      authorized = !!data.user;
    }
    if (!authorized) {
      return new Response(JSON.stringify({ error: "unauthorized" }), {
        status: 401,
        headers: { ...CORS, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const title = String(body.title ?? "Vertex").slice(0, 120);
    const text = String(body.body ?? "").slice(0, 500);
    const url = String(body.url ?? "/").slice(0, 300);
    const tag = body.tag ? String(body.tag).slice(0, 80) : "vertex";
    const userIds = Array.isArray(body.user_ids)
      ? body.user_ids.filter((x: unknown) => typeof x === "string").slice(0, 500)
      : [];
    const broadcast = body.broadcast === true;
    const excludeUserId =
      typeof body.exclude_user_id === "string" ? body.exclude_user_id : null;

    if (!broadcast && userIds.length === 0) {
      return new Response(JSON.stringify({ error: "user_ids_required" }), {
        status: 400,
        headers: { ...CORS, "Content-Type": "application/json" },
      });
    }
    if (!title && !text) {
      return new Response(JSON.stringify({ error: "empty_notification" }), {
        status: 400,
        headers: { ...CORS, "Content-Type": "application/json" },
      });
    }

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
      auth: { persistSession: false },
    });
    let query = admin
      .from("push_subscriptions")
      .select("id, user_id, endpoint, p256dh, auth");
    if (!broadcast) query = query.in("user_id", userIds);
    const { data: rows, error } = await query;
    if (error) throw error;
    let subs = (rows ?? []) as {
      id: string;
      user_id: string;
      endpoint: string;
      p256dh: string;
      auth: string;
    }[];
    if (excludeUserId) subs = subs.filter((s) => s.user_id !== excludeUserId);

    const payload = te.encode(
      JSON.stringify({ title, body: text, url, tag }),
    );

    let sent = 0;
    let failed = 0;
    const expired: string[] = [];
    // Modest concurrency — push endpoints are external HTTP calls.
    for (let i = 0; i < (subs ?? []).length; i += 10) {
      await Promise.all(
        (subs ?? []).slice(i, i + 10).map(async (sub) => {
          try {
            const status = await sendOne(sub, payload);
            if (status === 404 || status === 410) {
              expired.push(sub.id);
            } else if (status >= 200 && status < 300) {
              sent++;
            } else {
              failed++;
            }
          } catch {
            failed++;
          }
        }),
      );
    }

    if (expired.length) {
      await admin.from("push_subscriptions").delete().in("id", expired);
    }

    return new Response(
      JSON.stringify({ sent, failed, removed: expired.length }),
      { status: 200, headers: { ...CORS, "Content-Type": "application/json" } },
    );
  } catch (e) {
    return new Response(
      JSON.stringify({ error: "internal", detail: String(e) }),
      { status: 500, headers: { ...CORS, "Content-Type": "application/json" } },
    );
  }
});
