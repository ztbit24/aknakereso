const CACHE_NAME = "aknakereso-v2";
const ASSETS = [
  ".",
  "index.html",
  "manifest.webmanifest",
  "icon.svg",
  "assets/icons/icon-192.png",
  "assets/icons/icon-512.png",
  "assets/styles.css",
  "assets/app.js",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => name !== CACHE_NAME).map((name) => caches.delete(name))))
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(caches.match(event.request).then((cached) => cached || fetch(event.request)));
});
