/* AI Horizon Service Worker – minimal offline-first caching */

const SW_VERSION = "v3";
const PRECACHE = `aih-precache-${SW_VERSION}`;
const RUNTIME = `aih-runtime-${SW_VERSION}`;

// Core assets required to load/play offline after first visit.
// Include both production (bundle.js) and dev (dist/bundle.js) paths for flexibility.
const PRECACHE_URLS = [
  "/",
  "/index.html",
  "/about.html",
  "/offline.html",
  "/style.css",
  "/favicon.png",
  "/manifest.webmanifest",
  "/bundle.js",
  "/dist/bundle.js",
];

self.addEventListener("install", (event) => {
  // Cache each asset independently so a single 404 (e.g. /bundle.js in dev) doesn't abort the whole precache.
  event.waitUntil(
    (async () => {
      const cache = await caches.open(PRECACHE);
      await Promise.all(
        PRECACHE_URLS.map(async (u) => {
          try {
            const req = new Request(u, { cache: "reload" });
            const res = await fetch(req);
            if (res && res.ok) await cache.put(req, res);
          } catch (_) {
            // Ignore failure for this asset.
          }
        })
      );
    })()
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (k) =>
                (k.startsWith("aih-precache-") || k.startsWith("aih-runtime-")) &&
                k !== PRECACHE &&
                k !== RUNTIME
            )
            .map((k) => caches.delete(k))
        )
      )
  );
  self.clients.claim();
});

// Navigation requests: network first; on failure serve offline.html if present, else index.html.
async function handleNavigation(request) {
  try {
    const networkResponse = await fetch(request);
    // Update runtime cache so subsequent visits while offline work.
    const cache = await caches.open(RUNTIME);
    cache.put(request, networkResponse.clone());
    return networkResponse;
  } catch (_) {
    const cache = await caches.open(PRECACHE);
    const offline = await cache.match("/offline.html");
    if (offline) return offline;
    const cachedIndex = await cache.match("/index.html");
    if (cachedIndex) return cachedIndex;
    return new Response("<h1>Offline</h1>", { headers: { "Content-Type": "text/html" } });
  }
}

// Static asset requests: cache-first, fall back to network.
async function handleAsset(request) {
  const cache = await caches.open(PRECACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  try {
    const response = await fetch(request);
    // Only cache successful same-origin GET responses.
    if (response.ok && request.url.startsWith(self.location.origin)) {
      cache.put(request, response.clone());
    }
    return response;
  } catch (_) {
    return cached || Response.error();
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  // Only handle same-origin requests; let cross-origin (API, fonts) pass through.
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(handleNavigation(request));
    return;
  }

  // Ignore non-GET.
  if (request.method !== "GET") return;

  // Favicon fallback: serve the cached PNG if the browser auto-requests /favicon.ico.
  if (url.pathname === "/favicon.ico") {
    event.respondWith(
      (async () => {
        const cache = await caches.open(PRECACHE);
        const png = await cache.match("/favicon.png");
        if (png) return png;
        try {
          return await fetch("/favicon.png");
        } catch (_) {
          // 204 must not include a body; return null body to satisfy spec.
          return new Response(null, { status: 204 });
        }
      })()
    );
    return;
  }

  // Treat JS/CSS/PNG/manifest as assets.
  if (
    /\.(?:js|css|png|webmanifest)$/.test(url.pathname) ||
    url.pathname === "/" ||
    url.pathname.endsWith(".html")
  ) {
    event.respondWith(handleAsset(request));
  }
});
