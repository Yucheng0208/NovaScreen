// 離線快取（瀏覽器只在 localhost 或 https 下啟用 Service Worker）
const CACHE = 'signage-v3';
self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['/', '/i18n.js', '/render.js', '/cast.js', '/render.css'])));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.hostname === 'cdnjs.cloudflare.com') {
    // Font Awesome 等外部資源：快取後離線也能顯示
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((r) => {
      const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r;
    })));
    return;
  }
  if (url.origin !== location.origin) return;
  if (url.pathname.startsWith('/uploads/')) {
    // 圖片：先用快取
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((r) => {
      if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
      return r;
    })));
  } else if (!url.pathname.startsWith('/admin')) {
    // 其他：先連線，失敗再用快取
    e.respondWith(fetch(e.request).then((r) => {
      if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true })));
  }
});
