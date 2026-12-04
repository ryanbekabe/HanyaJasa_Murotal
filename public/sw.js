/* Service worker Murotal: menyimpan kerangka aplikasi agar bisa dibuka tanpa internet.
 * Audio TIDAK lewat sini: unduhan dikelola app.js di cache 'murotal-audio-v1',
 * dan streaming dari penyedia dibiarkan langsung ke jaringan. */
const VERSI = 'murotal-shell-v2';
const BERKAS = ['/', '/index.html', '/style.css?v=2', '/app.js?v=2', '/data/surah.js?v=2',
  '/manifest.webmanifest', '/ikon/ikon-192.png', '/ikon/ikon-512.png', '/ikon/ikon-maskable-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSI).then((c) => c.addAll(BERKAS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((k) => Promise.all(
    k.filter((n) => n.startsWith('murotal-shell-') && n !== VERSI).map((n) => caches.delete(n))
  )).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return; // audio & pihak lain: langsung ke jaringan
  if (e.request.mode === 'navigate') {
    // halaman: utamakan jaringan (agar pembaruan cepat sampai), cadangan dari cache
    e.respondWith(fetch(e.request).then((r) => {
      const salin = r.clone(); caches.open(VERSI).then((c) => c.put('/', salin)); return r;
    }).catch(() => caches.match('/')));
    return;
  }
  e.respondWith(caches.match(e.request).then((ada) => ada || fetch(e.request)));
});
