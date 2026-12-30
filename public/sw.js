const CACHE_VERSION = "garza-casas-v2";
const SHELL_CACHE = `${CACHE_VERSION}-shell`;
const RUNTIME_CACHE = `${CACHE_VERSION}-runtime`;
const IMAGE_CACHE = `${CACHE_VERSION}-images`;
const MAX_RUNTIME_ENTRIES = 40;
const MAX_IMAGE_ENTRIES = 80;

const PRECACHE_URLS = [
  "/",
  "/offline",
  "/propiedades",
  "/favoritos",
  "/comparar",
  "/icons/icon-192x192.png",
  "/icons/icon-512x512.png",
];

const NETWORK_ONLY_PREFIXES = ["/api/", "/auth/", "/admin/", "/dashboard/", "/login", "/registro"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) =>
        Promise.allSettled(PRECACHE_URLS.map((url) => cache.add(url)))
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !key.startsWith(CACHE_VERSION))
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

async function trimCache(cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length <= maxEntries) return;
  await Promise.all(
    keys.slice(0, keys.length - maxEntries).map((req) => cache.delete(req))
  );
}

function isNetworkOnly(url) {
  if (url.origin === self.location.origin) {
    return NETWORK_ONLY_PREFIXES.some((prefix) =>
      url.pathname.startsWith(prefix)
    );
  }
  if (url.hostname.endsWith("supabase.co")) {
    return !url.pathname.startsWith("/storage/v1/object/public/");
  }
  return false;
}

async function networkFirstNavigation(request) {
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      const cache = await caches.open(RUNTIME_CACHE);
      await cache.put(request, response.clone());
      trimCache(RUNTIME_CACHE, MAX_RUNTIME_ENTRIES);
    }
    return response;
  } catch {
    const cached = await caches.match(request);
    if (cached) return cached;
    const offlinePage = await caches.match("/offline");
    return (
      offlinePage ||
      new Response("Sin conexión", {
        status: 503,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      })
    );
  }
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(RUNTIME_CACHE);
  const cached = await cache.match(request);
  const networkPromise = fetch(request)
    .then((response) => {
      if (response && response.ok) {
        cache.put(request, response.clone()).then(() => {
          trimCache(RUNTIME_CACHE, MAX_RUNTIME_ENTRIES);
        });
      }
      return response;
    })
    .catch(() => cached);

  return cached || networkPromise;
}

async function cacheFirstImage(request) {
  const cache = await caches.open(IMAGE_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;

  try {
    const response = await fetch(request);
    if (response && (response.ok || response.type === "opaque")) {
      await cache.put(request, response.clone());
      trimCache(IMAGE_CACHE, MAX_IMAGE_ENTRIES);
    }
    return response;
  } catch {
    return new Response("", { status: 404 });
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.protocol !== "http:" && url.protocol !== "https:") return;
  if (isNetworkOnly(url)) return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirstNavigation(request));
    return;
  }

  if (request.destination === "image") {
    event.respondWith(cacheFirstImage(request));
    return;
  }

  if (
    url.origin === self.location.origin &&
    (url.pathname.startsWith("/_next/static/") ||
      url.pathname.startsWith("/icons/") ||
      request.destination === "font" ||
      request.destination === "style" ||
      request.destination === "script")
  ) {
    event.respondWith(staleWhileRevalidate(request));
  }
});
