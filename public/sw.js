/* 石門大草坪 Service Worker：離線優先的靜態資產快取 */
const CACHE = 'shimen-great-lawn-v1';
const CORE = ['/', '/index.html', '/favicon.svg', '/site.webmanifest'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(CORE)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // 僅處理同源請求；Google Analytics / 地圖等跨域請求直接放行
  if (url.origin !== self.location.origin) return;

  // 五線地圖離線時不回傳舊首頁，亦不快取路線圖。
  if (['/longtan-route-map', '/longtan-route-map/', '/longtan-route-map.html', '/longtan-route-map/index', '/longtan-route-map/index/', '/longtan-route-map/index.html', '/longtan-route-map.svg'].includes(url.pathname)) return;

  // HTML 導覽：network-first，離線時退回快取的首頁
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
          return response;
        })
        .catch(() => caches.match(request).then((r) => r || caches.match('/index.html')))
    );
    return;
  }

  // 靜態資產：cache-first，並在背景回填更新
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) {
        event.waitUntil(
          fetch(request)
            .then((response) => caches.open(CACHE).then((cache) => cache.put(request, response.clone())))
            .catch(() => undefined)
        );
        return cached;
      }
      return fetch(request)
        .then((response) => {
          if (response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);
    })
  );
});
