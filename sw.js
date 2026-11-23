// ══════════════════════════════════════════════════════════
// BAN MAKKURAGA GRUP — SERVICE WORKER
// Wajib satu folder dengan index.html.
// Tugas: simpan app shell di HP supaya aplikasi bisa DIBUKA tanpa sinyal.
// Data input & daftar master disimpan oleh index.html sendiri (localStorage),
// dan dikirim ke Sheets saat aplikasi dibuka dalam keadaan online.
// Tiap kali index.html diubah & di-upload ulang: NAIKKAN CACHE_NAME (v1 -> v2, dst).
// ══════════════════════════════════════════════════════════

const CACHE_NAME = 'ban-shell-v1';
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

// Install: simpan tiap file sendiri-sendiri, satu file gagal tidak menggagalkan yang lain.
self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE_NAME).then(cache =>
      Promise.allSettled(APP_SHELL.map(url => cache.add(url).catch(() => null)))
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

// Fetch: tampil dari cache dulu (instan di sinyal jelek), lalu perbarui cache diam-diam
// di background untuk pembukaan berikutnya. Request ke Google Apps Script (domain lain)
// dan POST tidak disentuh sama sekali, jadi data selalu langsung ke server.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (new URL(req.url).origin !== self.location.origin) return;

  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(cached => {
      const network = fetch(req).then(res => {
        if (res && res.ok) { const copy = res.clone(); caches.open(CACHE_NAME).then(c => c.put(req, copy)); }
        return res;
      }).catch(() => null);

      if (cached) { e.waitUntil(network); return cached; }
      return network.then(res => res || (req.mode === 'navigate' ? caches.match('./index.html') : new Response('', { status: 504, statusText: 'Offline & tidak ada cache' })));
    })
  );
});
