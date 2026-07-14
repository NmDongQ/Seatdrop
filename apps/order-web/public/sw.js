const CACHE_NAME = "seatdrop-order-v3";
const APP_SHELL = ["/manifest.webmanifest", "/menu-sprite.jpg"];

async function cacheAppShell() {
  const cache = await caches.open(CACHE_NAME);
  const htmlResponse = await fetch("/");
  await cache.put("/", htmlResponse.clone());
  const html = await htmlResponse.text();
  const assetPaths = [...html.matchAll(/(?:src|href)="([^\"]+)"/g)]
    .map((match) => match[1])
    .filter((path) => path.startsWith("/") && !path.startsWith("//"));
  await cache.addAll([...new Set([...APP_SHELL, ...assetPaths])]);
}

self.addEventListener("install", (event) => {
  event.waitUntil(cacheAppShell());
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const cached = await caches.match(request, { ignoreVary: true });
        return cached || caches.match("/", { ignoreVary: true });
      }),
    );
    return;
  }

  event.respondWith(
    caches.match(request, { ignoreVary: true }).then(async (cached) => {
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok && url.origin === self.location.origin) {
        const copy = response.clone();
        void caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
      }
      return response;
    }),
  );
});
