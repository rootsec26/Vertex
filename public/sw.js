/* Vertex service worker — offline-first app shell.
 * Network-first for navigations (fresh pages, cache fallback = instant load),
 * cache-first for hashed static assets, fonts and icons.
 * Never caches Supabase/API traffic or non-GET requests. */
const CACHE = "vertex-v2";
const PRECACHE = [
  "/",
  "/install",
  "/login",
  "/manifest.webmanifest",
  "/icon.svg",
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
        .catch(() => caches.match(req).then((r) => r || caches.match("/"))),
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
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copy));
            }
            return res;
          }),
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
          .catch(() => hit);
        return hit || fetched;
      },
    ),
  );
});
