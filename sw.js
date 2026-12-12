// ══════════════════════════════════════════════════════════
// BAN MAKKURAGA GRUP — SERVICE WORKER
// Wajib satu folder dengan index.html.
// Tugas: simpan app shell di HP supaya aplikasi bisa DIBUKA tanpa sinyal.
// Data input & daftar master disimpan oleh index.html sendiri (localStorage),
// dan dikirim ke Sheets saat aplikasi dibuka dalam keadaan online.
// Tiap kali index.html diubah & di-upload ulang: NAIKKAN CACHE_NAME (v3 -> v4, dst).
// ══════════════════════════════════════════════════════════

const CACHE_NAME = 'ban-shell-v4';
const NET_TIMEOUT = 4000;   // ms. Sinyal lambat lebih dari ini → pakai salinan di HP dulu
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './favicon-32.png',
  './apple-touch-icon.png',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png'
];

// Install: simpan tiap file sendiri-sendiri (selalu ambil yang terbaru dari server, bukan cache browser),
// satu file gagal tidak menggagalkan yang lain.
self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE_NAME).then(cache =>
      Promise.allSettled(APP_SHELL.map(url => cache.add(new Request(url, { cache: 'reload' })).catch(() => null)))
    )
  );
  self.skipWaiting();
});

// Activate: buang cache versi lama.
self.addEventListener('activate', e => {
  e.waitUntil(
    Promise.all([
      caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))),
      self.clients.claim()
    ])
  );
});

// Halaman utama (index.html): SERVER DULU supaya tombol refresh / buka ulang langsung dapat versi terbaru.
// Kalau offline atau sinyal terlalu lambat (> NET_TIMEOUT) → pakai salinan di HP.
function networkFirst(req) {
  return new Promise(resolve => {
    let done = false;
    const fromCache = () => caches.match(req, { ignoreSearch: true }).then(c => c || caches.match('./index.html'));
    const timer = setTimeout(() => {
      fromCache().then(c => { if (!done && c) { done = true; resolve(c); } });
    }, NET_TIMEOUT);
    fetch(req.url, { cache: 'no-cache' }).then(res => {
      clearTimeout(timer);
      if (res && res.ok) { const copy = res.clone(); caches.open(CACHE_NAME).then(c => c.put(req, copy)); }
      if (!done) { done = true; resolve(res); }
    }).catch(() => {
      clearTimeout(timer);
      if (!done) fromCache().then(c => { done = true; resolve(c || new Response('', { status: 504, statusText: 'Offline & tidak ada cache' })); });
    });
  });
}

// File lain (ikon, manifest): tampil dari cache dulu, lalu diperbarui diam-diam di background.
// Request ke Google Apps Script (domain lain) dan POST tidak disentuh sama sekali, jadi data selalu langsung ke server.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const isPage = req.mode === 'navigate' || url.pathname.endsWith('/index.html') || url.pathname.endsWith('/');
  if (isPage) { e.respondWith(networkFirst(req)); return; }

  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(cached => {
      const network = fetch(req).then(res => {
        if (res && res.ok) { const copy = res.clone(); caches.open(CACHE_NAME).then(c => c.put(req, copy)); }
        return res;
      }).catch(() => null);

      if (cached) { e.waitUntil(network); return cached; }
      return network.then(res => res || new Response('', { status: 504, statusText: 'Offline & tidak ada cache' }));
    })
  );
});
