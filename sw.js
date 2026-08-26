/* Feed the Week service worker.
   App shell is cache-first so the app opens instantly and works with no signal.
   prices.json is never cached, so a fresh price list is always picked up. */
var CACHE = "ftw-v2.0.2";
var SHELL = ["./", "./index.html", "./manifest.webmanifest", "./icon-180.png", "./icon-192.png", "./icon-512.png"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(SHELL.map(function (u) {
      return c.add(u).catch(function () {});   // never fail the install on one missing file
    }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.map(function (k) { return k === CACHE ? null : caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== location.origin) return;

  // Live data: always straight to the network, never served stale.
  if (url.pathname.indexOf("prices.json") !== -1) {
    e.respondWith(fetch(req, { cache: "no-store" }).catch(function () {
      return new Response("{}", { status: 504, headers: { "Content-Type": "application/json" } });
    }));
    return;
  }

  // App shell: cache first, refresh quietly in the background.
  e.respondWith(caches.match(req).then(function (hit) {
    var net = fetch(req).then(function (res) {
      if (res && res.ok) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); });
      }
      return res;
    }).catch(function () { return hit; });
    return hit || net;
  }));
});
