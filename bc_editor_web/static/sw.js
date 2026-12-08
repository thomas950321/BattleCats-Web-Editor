const CACHE_NAME = 'bc-editor-cache-v11';

const STATIC_ASSETS = [
  '/',
  '/static/index.html',
  '/static/style.css',
  '/static/app.js',
  '/static/i18n.js',
  '/static/manifest.json',
  '/static/favicon.ico',
  '/static/apple-touch-icon.png',
  '/static/icons/icon-192.png',
  '/static/icons/icon-512.png',
  '/static/icons/icon-maskable-192.png',
  '/static/icons/icon-maskable-512.png',
  '/static/images/cat.webp',
  '/static/images/deco_btn01.webp',
  '/static/images/icon_language.svg',
  '/static/images/arrow01.svg',
  '/static/images/img_game01_tw.webp',
  '/static/images/img_game02_tw.webp',
  '/static/images/img_game05_tw.webp',
  '/static/images/img_game07_tw.webp',
  '/static/images/news_lucky.jpg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS);
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // 1. 非 GET 請求直接送往網路，不快取
  if (request.method !== 'GET') {
    return;
  }

  // 2. API 與 後台操作請求：Network-Only (不快取避免資料或驗證失效)
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/admin/') ||
    url.pathname.startsWith('/login') ||
    url.pathname.startsWith('/save/') ||
    url.pathname.startsWith('/session/')
  ) {
    return;
  }

  // 3. 圖片與圖示資源：Stale-While-Revalidate（優先秒開快取，背景更新）
  if (
    url.pathname.startsWith('/static/images/') ||
    url.pathname.startsWith('/static/icons/') ||
    url.pathname === '/static/favicon.ico' ||
    url.pathname === '/static/apple-touch-icon.png'
  ) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              cache.put(request, networkResponse.clone());
            }
            return networkResponse;
          })
          .catch(() => cached);
        return cached || networkPromise;
      })
    );
    return;
  }

  // 4. 其他靜態資源與前端頁面：Network-First，斷網時回退快取 (Offline Fallback)
  event.respondWith(
    fetch(request)
      .then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200) {
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(request, responseToCache);
          });
        }
        return networkResponse;
      })
      .catch(async () => {
        const cachedResponse = await caches.match(request);
        if (cachedResponse) {
          return cachedResponse;
        }
        // 如果是導航請求且無網路，回傳快取的首頁
        if (request.mode === 'navigate') {
          return caches.match('/') || caches.match('/static/index.html');
        }
        return new Response('離線模式且無快取資源', {
          status: 503,
          statusText: 'Service Unavailable',
          headers: new Headers({ 'Content-Type': 'text/plain; charset=utf-8' })
        });
      })
  );
});
