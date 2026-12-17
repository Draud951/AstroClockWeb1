// Service worker: keeps a copy of every file of the app on the device, so the
// clock opens instantly and works without internet.
// VERSION and FILES are filled in by tools/update_web.py - run it before publishing.

const VERSION = "39e092d951";
const FILES = [
  "./",
  "./assets/dial/dial.svg",
  "./assets/dial/dial_finish.webp",
  "./assets/hands/date-hand.svg",
  "./assets/hands/day-hand.svg",
  "./assets/hands/hour-hand.svg",
  "./assets/hands/minute-hand.svg",
  "./assets/hands/moon-hand.svg",
  "./assets/hands/rise1.svg",
  "./assets/hands/rise2.svg",
  "./assets/hands/second-hand.svg",
  "./assets/hands/second-time-zone.svg",
  "./assets/hands/set1.svg",
  "./assets/hands/set2.svg",
  "./assets/hands/zodiac-hand.svg",
  "./assets/moon/crescent_1.webp",
  "./assets/moon/crescent_2.webp",
  "./assets/moon/crescent_3.webp",
  "./assets/moon/crescent_4.webp",
  "./assets/moon/crescent_5.webp",
  "./assets/moon/crescent_6.webp",
  "./assets/moon/crescent_7.webp",
  "./assets/moon/crescent_8.webp",
  "./assets/moon/new_moon.webp",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./index.html",
  "./js/app.js",
  "./js/astro.js",
  "./js/cities.js",
  "./js/design.js",
  "./js/geometry.js",
  "./manifest.webmanifest",
  "./style.css",
  "./vendor/astronomy.browser.min.js"
];

const CACHE = "astro-clock-" + VERSION;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  // delete the copies of older versions
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then(
      (hit) => hit || fetch(event.request)
    )
  );
});
