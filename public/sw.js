/* Vertex service worker — offline-first app shell.
 * Network-first for navigations (fresh pages, cache fallback = instant load),
 * cache-first for hashed static assets, fonts and icons.
 * Never caches Supabase/API traffic or non-GET requests. */
const CACHE = "vertex-v3";

/** Last-resort Response so respondWith never resolves to undefined. */
function offlineResponse() {
  return caches
    .match("/")
    .then((r) => r || new Response("Offline", { status: 503, statusText: "Offline" }));
}
const PRECACHE = [
  "/",
  "/install",
  "/login",
  "/manifest.webmanifest",
  "/favicon.png",
  "/apple-touch-icon.png",
  "/icon-192.png",
  "/icon-512.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Never touch API/auth/realtime traffic on our origin.
  if (url.origin === self.location.origin) {
    if (url.pathname.startsWith("/api/") || url.pathname.includes("supabase")) return;
  } else {
    // Cross-origin: only cache font CDNs, never Supabase/API calls.
    const cacheableFont =
      url.hostname === "fonts.gstatic.com" || url.hostname === "fonts.googleapis.com";
    if (!cacheableFont) return;
  }

  // Navigations: network-first, fall back to the cached page then the shell.
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || offlineResponse())),
    );
    return;
  }

  // Hashed build assets + static files: cache-first (immutable URLs).
  if (
    url.origin === self.location.origin &&
    (url.pathname.startsWith("/_next/static/") ||
      /\.(?:png|jpg|jpeg|svg|webp|avif|ico|woff2?|ttf|otf|css|js|json|webmanifest)$/i.test(
        url.pathname,
      ))
  ) {
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req)
            .then((res) => {
              if (res.ok) {
                const copy = res.clone();
                caches.open(CACHE).then((c) => c.put(req, copy));
              }
              return res;
            })
            .catch(() => offlineResponse()),
      ),
    );
    return;
  }

  // Everything else (incl. cross-origin fonts CSS): stale-while-revalidate.
  e.respondWith(
    caches.match(req).then(
      (hit) => {
        const fetched = fetch(req)
          .then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copy));
            }
            return res;
          })
          .catch(() => hit || offlineResponse());
        return hit || fetched;
      },
    ),
  );
});

/* ------------------------- Web Push handlers ------------------------ */

self.addEventListener("push", (e) => {
  let data = {};
  try {
    data = e.data ? e.data.json() : {};
  } catch {
    try {
      data = { body: e.data ? e.data.text() : "" };
    } catch {
      data = {};
    }
  }
  const title = data.title || "Vertex";
  e.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "",
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      tag: data.tag || "vertex",
      renotify: true,
      dir: "rtl",
      lang: "ar",
      data: { url: data.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const target = e.notification.data?.url || "/";
  e.waitUntil(
    clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((list) => {
        for (const client of list) {
          if ("focus" in client) {
            if ("navigate" in client) client.navigate(target);
            return client.focus();
          }
        }
        return clients.openWindow(target);
      }),
  );
});
