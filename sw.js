/* Service Worker — offline production cache */
const CACHE = "jewel-legend-v3.2.0-board3d";
const ASSETS = [
  "./",
  "./index.html",
  "./css/style.css",
  "./js/i18n.js",
  "./js/levels.js",
  "./js/save.js",
  "./js/audio.js",
  "./js/fx.js",
  "./js/board.js",
  "./js/game.js",
  "./js/ui.js",
  "./js/app.js",
  "./js/models3d.js",
  "./js/board3d.js",
  "./manifest.webmanifest",
  "./assets/icon.svg",
  "./vendor/three/three.module.js",
  "./vendor/three/GLTFLoader.js",
  "./vendor/utils/BufferGeometryUtils.js",
  "./assets/models/Gem01_Art.glb",
  "./assets/models/Gem02_Art.glb",
  "./assets/models/Gem03_Art.glb",
  "./assets/models/Crystal_Small_01.glb",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  event.respondWith(
    caches.match(req).then((cached) => {
      const fetched = fetch(req)
        .then((res) => {
          if (res && res.ok && new URL(req.url).origin === self.location.origin) {
            const clone = res.clone();
            caches.open(CACHE).then((c) => c.put(req, clone));
          }
          return res;
        })
        .catch(() => cached);
      return cached || fetched;
    })
  );
});
