const CACHE_NAME = 'study-bloom-v3';

const CORE_ASSETS = [
    './',
    './index.html',
    './manifest.json',
    './assets/icon.svg',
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

        try {
            const res = await fetch('./questJSON/index.json');
            if (res.ok) {
                const list = await res.json();
                const jsonUrls = list.map((item) => `./questJSON/${item.file}`);
                await cache.addAll(jsonUrls);
            }
        } catch (_) { }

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

    // App nội bộ: Network-First (luôn lấy bản mới trên GitHub khi có mạng, mất mạng lùi về Cache)
    if (url.origin === self.location.origin) {
        event.respondWith((async () => {
            const cache = await caches.open(CACHE_NAME);
            try {
                const networkResponse = await fetch(request);
                if (networkResponse && networkResponse.ok) {
                    cache.put(request, networkResponse.clone());
                }
                return networkResponse;
            } catch (_) {
                const cached = await cache.match(request);
                if (cached) return cached;
                if (request.mode === 'navigate') return cache.match('./index.html');
                return new Response('Offline', { status: 503 });
            }
        })());
        return;
    }

    // CDN (KaTeX, Mammoth, Fonts): Cache-First để mở offline siêu nhanh
    event.respondWith((async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(request);
        if (cached) return cached;
        try {
            const networkResponse = await fetch(request);
            if (networkResponse && networkResponse.ok) {
                cache.put(request, networkResponse.clone());
            }
            return networkResponse;
        } catch (_) {
            return new Response('Offline', { status: 503 });
        }
    })());
});