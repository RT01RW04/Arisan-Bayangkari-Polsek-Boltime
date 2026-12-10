/* Service worker — cache shell aplikasi agar bisa dipakai offline */
var CACHE = "bbs-pengelola-v4";
var ASSETS = [
  "./",
  "./index.html",
  "./css/app.css",
  "./js/config.js",
  "./js/ui.js",
  "./js/api.js",
  "./js/app.js",
  "./manifest.json",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/maskable-512.png",
  "./icons/apple-touch-icon.png"
];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return; // biarkan POST API lewat jaringan
  var url = new URL(req.url);
  if (url.origin !== location.origin) return;
  // Stale-while-revalidate: tampil instan dari cache, diperbarui di belakang layar
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (hit) {
      var net = fetch(req).then(function (res) {
        if (res && res.status === 200 && res.type === "basic") {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
        }
        return res;
      }).catch(function () {
        return hit || (req.mode === "navigate" ? caches.match("./index.html") : undefined);
      });
      return hit || net;
    })
  );
});

/* ===== Pengingat H-2 (2 hari sebelum tgl 20): periodic sync + klik notifikasi ===== */
function kirimNotifPengingat_() {
  var tgl = new Date().getDate();
  if (tgl < 18 || tgl > 20) return Promise.resolve();
  var pesan = tgl === 20 ? "Hari ini pertemuan arisan rutin tanggal 20 — sampai jumpa!"
    : (tgl === 19 ? "Besok pertemuan arisan rutin tanggal 20. Siapkan iuran & kode billing Anda."
                  : "2 hari lagi pertemuan arisan rutin tanggal 20. Jangan lupa hadir!");
  return self.registration.showNotification("Pengingat Arisan Bayangkari", {
    body: pesan, icon: "icons/icon-192.png", badge: "icons/icon-192.png", tag: "pengingat-arisan"
  });
}
self.addEventListener("periodicsync", function (e) {
  if (e.tag === "pengingat-arisan") e.waitUntil(kirimNotifPengingat_());
});
self.addEventListener("notificationclick", function (e) {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (ws) {
    for (var i = 0; i < ws.length; i++) if ("focus" in ws[i]) return ws[i].focus();
    return clients.openWindow("./");
  }));
});
