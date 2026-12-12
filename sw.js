/* Offline cache. Bump VERSION with every release so that the new files are fetched. */
const VERSION = "thermasense-0.3.5";
const FILES = [
  "./", "index.html", "manifest.webmanifest", "css/app.css", "icons/icon.svg", "icons/icon-192.png",
  "src/ui/app.js", "src/ui/phchart.js", "src/ui/phexplain.js", "src/core/thermo.js", "src/core/cycle.js", "src/core/plausibility.js", "src/core/diagnose.js",
  "src/data/refrigerants.json", "src/data/fields.js", "src/data/examples.js", "src/data/symptoms.js",
  "src/i18n/i18n.js", "src/i18n/fi.js", "src/i18n/en.js",
];
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
/* Own files: cache first (versioned). Fonts: cached after the first load. */
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  const font = u.hostname === "fonts.googleapis.com" || u.hostname === "fonts.gstatic.com";
  if (u.origin !== location.origin && !font) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: !font }).then((hit) => hit || fetch(e.request).then((res) => {
    if (res.ok || res.type === "opaque") { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
    return res;
  })));
});
