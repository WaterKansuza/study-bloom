const CACHE_NAME = 'study-bloom-v3';

const CORE_ASSETS = [
    './',
    './index.html',
    './manifest.json',
    './assets/icon.svg',
    './assets/social-preview.svg',
    './css/style.css',
    './js/app.js',
    './js/db.js',
    './js/renderer.js',
    './js/parser.js',
    './js/quiz.js',
    './js/dashboard.js',
    './questJSON/index.json'
];

const CDN_ASSETS = [
    'https://cdn.jsdelivr.net/npm/mammoth@1.13.1/mammoth.browser.min.js',
    'https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/katex.min.css',
    'https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/katex.min.js',
    'https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/contrib/auto-render.min.js'
];

self.addEventListener('install', (event) => {
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE_NAME);
        await cache.addAll(CORE_ASSETS);

        // Tự động cache các file JSON mặc định được khai báo trong questJSON/index.json
        try {
            const res = await fetch('./questJSON/index.json');
            if (res.ok) {
                const list = await res.json();
                const jsonUrls = list.map((item) => `./questJSON/${item.file}`);
                await cache.addAll(jsonUrls);
            }
        } catch (_) {
            // Bỏ qua nếu chưa có mạng khi install
        }

        // Cache CDN thư viện phục vụ đọc Word & Toán học offline
        await Promise.allSettled(
            CDN_ASSETS.map(async (url) => {
                try {
                    const resp = await fetch(url, { mode: 'cors' });
                    if (resp.ok) await cache.put(url, resp);
                } catch (_) { }
            })
        );

        self.skipWaiting();
    })());
});

self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)));
        await self.clients.claim();
    })());
});

self.addEventListener('fetch', (event) => {
    const { request } = event;
    if (request.method !== 'GET') return;

    const url = new URL(request.url);

    // Cache-first cho tài nguyên nội bộ & CDN (bao gồm font của KaTeX)
    event.respondWith((async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(request, { ignoreSearch: false });
        if (cached) {
            // Stale-while-revalidate nhẹ cho file nội bộ khi có mạng
            if (url.origin === self.location.origin) {
                fetch(request).then((netResp) => {
                    if (netResp && netResp.ok) cache.put(request, netResp.clone());
                }).catch(() => { });
            }
            return cached;
        }

        try {
            const networkResponse = await fetch(request);
            if (networkResponse && networkResponse.ok) {
                cache.put(request, networkResponse.clone());
            }
            return networkResponse;
        } catch (_) {
            // Fallback về trang chủ nếu điều hướng offline
            if (request.mode === 'navigate') {
                return cache.match('./index.html');
            }
            return new Response('Offline', { status: 503, statusText: 'Offline' });
        }
    })());
});