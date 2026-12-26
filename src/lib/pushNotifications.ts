"use client";

import { getSupabase } from "./supabase";

/**
 * Web Push subscription management.
 * The VAPID *private* key never leaves Supabase secrets — the browser only
 * needs the public key to create a PushSubscription.
 */

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

export function isPushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window &&
    !!VAPID_PUBLIC_KEY
  );
}

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const b64 = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function getRegistration(): Promise<ServiceWorkerRegistration | null> {
  const existing = await navigator.serviceWorker.getRegistration();
  if (existing) return existing;
  // Dev fallback: PwaRegister only registers in production.
  try {
    return await navigator.serviceWorker.register("/sw.js");
  } catch {
    return null;
  }
}

/** Ask permission + create/refresh the push subscription row. */
export async function enablePushNotifications(): Promise<{
  ok: boolean;
  reason?: "unsupported" | "denied" | "error";
}> {
  if (!isPushSupported()) return { ok: false, reason: "unsupported" };
  try {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") return { ok: false, reason: "denied" };

    const reg = await getRegistration();
    if (!reg) return { ok: false, reason: "error" };
    await navigator.serviceWorker.ready;

    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) as BufferSource,
      });
    }

    const json = sub.toJSON() as {
      endpoint?: string;
      keys?: { p256dh?: string; auth?: string };
    };
    if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
      return { ok: false, reason: "error" };
    }

    const sb = getSupabase();
    const { data: userData } = await sb.auth.getUser();
    const userId = userData.user?.id;
    if (!userId) return { ok: false, reason: "error" };

    const { error } = await sb.from("push_subscriptions").upsert(
      {
        user_id: userId,
        endpoint: json.endpoint,
        p256dh: json.keys.p256dh,
        auth: json.keys.auth,
        device_info: navigator.userAgent.slice(0, 300),
      },
      { onConflict: "endpoint" },
    );
    if (error) return { ok: false, reason: "error" };
    return { ok: true };
  } catch {
    return { ok: false, reason: "error" };
  }
}

/** Remove this device's subscription (browser + DB row). */
export async function disablePushNotifications(): Promise<void> {
  try {
    const reg = await getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      const endpoint = sub.endpoint;
      await sub.unsubscribe().catch(() => {});
      const sb = getSupabase();
      await sb.from("push_subscriptions").delete().eq("endpoint", endpoint);
    }
  } catch {
    /* best-effort */
  }
}

/** True when this device already has an active push subscription. */
export async function hasPushSubscription(): Promise<boolean> {
  try {
    const reg = await getRegistration();
    return !!(await reg?.pushManager.getSubscription());
  } catch {
    return false;
  }
}

/** Fire-and-forget push dispatch through the send-push edge function. */
export function dispatchPush(input: {
  userIds?: string[];
  broadcast?: boolean;
  excludeUserId?: string;
  title: string;
  body: string;
  url: string;
  tag?: string;
}): void {
  try {
    void getSupabase()
      .functions.invoke("send-push", { body: input })
      .catch(() => {});
  } catch {
    /* push is best-effort */
  }
}
