/* Lalalık Paneli — çevrimdışı önbellek.
   Panel önce ağdan (güncel sürüm) istenir. Ağ 4 saniyede cevap vermezse ya da hiç yoksa
   son kaydedilen kopya açılır; ağdan gelen yeni sürüm arka planda önbelleğe yazılır.
   Danışan verileri bu önbelleğe girmez: veriler tarayıcının yerel deposunda kalır. */
/* 2026.12.06w: v6. Aynı kökendeki danışan uygulamasının (lala-uyg-*) önbellekleri artık silinmiyor. */
var SURUM = 'lalalik-v6';
var KABUK = ['./', './index.html', './manifest.webmanifest', './ikon-192.png', './ikon-512.png'];
var BEKLE_MS = 4000;

self.addEventListener('install', function (e) {
    e.waitUntil(caches.open(SURUM).then(function (c) { return c.addAll(KABUK); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
    e.waitUntil(caches.keys().then(function (ks) {
        return Promise.all(ks.filter(function (k) { return k.indexOf('lalalik-') === 0 && k !== SURUM; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); }));
});

function anahtar(r) {
    /* Sayfa isteklerinin hepsi aynı kopyayı paylaşır (./ ile ./index.html aynı dosya). Diğer istekler sorgu kısmı
       atılarak saklanır: “surum.json?t=…” gibi her seferinde değişen adresler önbellekte birikmez. */
    /* Danışan sayfası (danisan.html) panelin kopyasının yerine yazılmasın: kendi adresiyle saklanır */
    var yol = r.url.split('#')[0].split('?')[0];
    return r.mode === 'navigate' && !/\/danisan\.html$/.test(yol) ? './index.html' : yol;
}

self.addEventListener('fetch', function (e) {
    var r = e.request;
    if (r.method !== 'GET' || new URL(r.url).origin !== self.location.origin) return;
    /* Sayfa isteğinde tarayıcı önbelleği atlanır, sunucuya “değişti mi?” diye sorulur (değişmediyse 304, hızlı). */
    var ag = fetch(r.mode === 'navigate' ? new Request(r.url, { cache: 'no-cache', credentials: 'same-origin' }) : r).then(function (yanit) {
        if (yanit && yanit.ok && yanit.type === 'basic') {
            var kopya = yanit.clone();
            e.waitUntil(caches.open(SURUM).then(function (c) { return c.put(anahtar(r), kopya); }));
        }
        return yanit;
    });
    var onbellek = function () {
        return caches.match(anahtar(r), { ignoreSearch: true }).then(function (x) {
            return x || caches.match(r, { ignoreSearch: true });
        });
    };
    e.respondWith(new Promise(function (coz) {
        var bitti = false;
        var ver = function (y) { if (!bitti && y) { bitti = true; coz(y); } };
        var sure = setTimeout(function () { onbellek().then(ver); }, BEKLE_MS);
        ag.then(function (y) { clearTimeout(sure); if (bitti) return; ver(y); })
          .catch(function () {
              clearTimeout(sure);
              onbellek().then(function (x) { if (x) ver(x); else if (!bitti) { bitti = true; coz(Response.error()); } });
          });
        /* Zaman aşımında önbellek boşsa ağı beklemeye devam et. */
        setTimeout(function () { if (!bitti) ag.then(ver).catch(function () {}); }, BEKLE_MS + 50);
    }));
});
