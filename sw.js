// Service worker: keeps a copy of every file of the app on the device, so the
// clock opens instantly and works without internet.
// VERSION and FILES are filled in by tools/update_web.py - run it before publishing.

const VERSION = "fb32f19eff";
const FILES = [
  "./",
  "./assets/dial/dial.svg",
  "./assets/dial/dial_finish.webp",
  "./assets/hands/hour.svg",
  "./assets/hands/minute.svg",
  "./assets/hands/moon.svg",
  "./assets/hands/moon_hand.svg",
  "./assets/hands/rise1.svg",
  "./assets/hands/rise2.svg",
  "./assets/hands/rise3.svg",
  "./assets/hands/rise4.svg",
  "./assets/hands/rise5.svg",
  "./assets/hands/second.svg",
  "./assets/hands/set1.svg",
  "./assets/hands/set2.svg",
  "./assets/hands/set3.svg",
  "./assets/hands/set4.svg",
  "./assets/hands/set5.svg",
  "./assets/hands/week.svg",
  "./assets/hands/year.svg",
  "./assets/hands/zone.svg",
  "./assets/moon/phase_00.webp",
  "./assets/moon/phase_01.webp",
  "./assets/moon/phase_02.webp",
  "./assets/moon/phase_03.webp",
  "./assets/moon/phase_04.webp",
  "./assets/moon/phase_05.webp",
  "./assets/moon/phase_06.webp",
  "./assets/moon/phase_07.webp",
  "./assets/moon/phase_08.webp",
  "./assets/moon/phase_09.webp",
  "./assets/moon/phase_10.webp",
  "./assets/moon/phase_11.webp",
  "./assets/moon/phase_12.webp",
  "./assets/moon/phase_13.webp",
  "./assets/moon/phase_14.webp",
  "./assets/moon/phase_15.webp",
  "./assets/moon/phase_16.webp",
  "./assets/moon/phase_17.webp",
  "./assets/moon/phase_18.webp",
  "./assets/moon/phase_19.webp",
  "./assets/moon/phase_20.webp",
  "./assets/moon/phase_21.webp",
  "./assets/moon/phase_22.webp",
  "./assets/moon/phase_23.webp",
  "./assets/moon/phase_24.webp",
  "./assets/moon/phase_25.webp",
  "./assets/moon/phase_26.webp",
  "./assets/moon/phase_27.webp",
  "./assets/moon/phase_28.webp",
  "./assets/moon/phase_29.webp",
  "./assets/moon/phase_30.webp",
  "./assets/moon/phase_31.webp",
  "./assets/moon/phase_32.webp",
  "./assets/moon/phase_33.webp",
  "./assets/moon/phase_34.webp",
  "./assets/moon/phase_35.webp",
  "./assets/moon/phase_36.webp",
  "./assets/moon/phase_37.webp",
  "./assets/moon/phase_38.webp",
  "./assets/moon/phase_39.webp",
  "./assets/moon/phase_40.webp",
  "./assets/moon/phase_41.webp",
  "./assets/moon/phase_42.webp",
  "./assets/moon/phase_43.webp",
  "./assets/moon/phase_44.webp",
  "./assets/moon/phase_45.webp",
  "./assets/moon/phase_46.webp",
  "./assets/moon/phase_47.webp",
  "./assets/moon/phase_48.webp",
  "./assets/moon/phase_49.webp",
  "./assets/moon/phase_50.webp",
  "./assets/moon/phase_51.webp",
  "./assets/moon/phase_52.webp",
  "./assets/moon/phase_53.webp",
  "./assets/moon/phase_54.webp",
  "./assets/moon/phase_55.webp",
  "./assets/moon/phase_56.webp",
  "./assets/moon/phase_57.webp",
  "./assets/moon/phase_58.webp",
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
