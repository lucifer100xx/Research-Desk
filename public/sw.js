// ResearchDesk service worker.
// Deliberately small: it never caches pages, API responses or files, because those hold
// private research and may be on a shared computer. It only keeps an offline notice so a
// failed navigation shows something useful instead of the browser's error page.
const CACHE = "rd-offline-v2";
const OFFLINE_URL = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll([OFFLINE_URL, "/icons/icon-192.png"])));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      if (self.registration.navigationPreload) {
        await self.registration.navigationPreload.enable();
      }
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    (async () => {
      try {
        const preload = await event.preloadResponse;
        if (preload) return preload;
      } catch {}
      try {
        return await fetch(event.request);
      } catch {
        // One retry: a single dropped request on a slow mobile connection
        // should not land the user on the offline page.
        try {
          return await fetch(event.request.url, { credentials: "same-origin" });
        } catch {
          return caches.match(OFFLINE_URL);
        }
      }
    })(),
  );
});
