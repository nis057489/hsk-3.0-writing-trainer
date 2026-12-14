/* The production build injects the asset list and revision above this file. */
const SCOPE_PATH = new URL(self.registration.scope).pathname;
const PREFIX = `hsk-writing:${SCOPE_PATH}:`;
const REVISION = typeof BUILD_REVISION === 'string' ? BUILD_REVISION : 'development';
const ASSET_CACHE = `${PREFIX}assets:${REVISION}`;
const RUNTIME_CACHE = `${PREFIX}pages:${REVISION}`;

self.addEventListener('install', event => {
    event.waitUntil((async () => {
        const assets = await caches.open(ASSET_CACHE);
        const pages = await caches.open(RUNTIME_CACHE);
        const response = await fetch(`${SCOPE_PATH}index.html`, { cache: 'reload' });
        if (!response.ok) throw new Error('App shell unavailable; keeping the previous offline version.');
        await pages.put(`${SCOPE_PATH}index.html`, response.clone());
        await pages.put(SCOPE_PATH, response);
        const list = ['manifest.json', 'icon.svg', ...(typeof PRECACHE_ASSETS === 'undefined' ? [] : PRECACHE_ASSETS)];
        // A failed required asset aborts installation; never claim offline readiness
        // with a missing lazy workspace or syllabus file.
        let next = 0;
        await Promise.all(Array.from({ length: 4 }, async () => {
            while (next < list.length) await assets.add(new Request(`${SCOPE_PATH}${list[next++]}`, { cache: 'reload' }));
        }));
        await self.skipWaiting();
    })());
});
self.addEventListener('activate', event => {
    event.waitUntil((async () => {
        const keys = await caches.keys();
        // Keep one previous deployment for tabs that still reference its lazy chunks.
        // Never remove another app's caches on a shared GitHub Pages origin.
        const previousAssets = keys.filter(k => k.startsWith(`${PREFIX}assets:`) && k !== ASSET_CACHE).at(-1);
        const previousPages = keys.filter(k => k.startsWith(`${PREFIX}pages:`) && k !== RUNTIME_CACHE).at(-1);
        const keep = [ASSET_CACHE, RUNTIME_CACHE, previousAssets, previousPages];
        await Promise.all(keys.filter(k => k.startsWith(PREFIX) && !keep.includes(k)).map(k => caches.delete(k)));
        await self.clients.claim();
    })());
});
self.addEventListener('fetch', event => {
    const request = event.request;
    const url = new URL(request.url);
    if (request.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(SCOPE_PATH)) return;
    if (request.mode === 'navigate') {
        event.respondWith((async () => {
            const cache = await caches.open(RUNTIME_CACHE);
            try {
                const response = await fetch(request);
                if (response.ok) await cache.put(request, response.clone());
                return response;
            } catch {
                const cached = await cache.match(request);
                if (cached) return cached;
                // Do not return HTML in place of an uncached PDF.
                if (url.pathname.endsWith('.pdf')) return new Response('Open this PDF online once to make it available offline.', { status: 503 });
                return (await cache.match(`${SCOPE_PATH}index.html`)) || Response.error();
            }
        })());
    } else if (url.pathname.startsWith(`${SCOPE_PATH}assets/`) || url.pathname.startsWith(`${SCOPE_PATH}fonts/`) || /\/(?:icon.svg|manifest.json)$/.test(url.pathname)) {
        event.respondWith((async () => {
            const cache = await caches.open(ASSET_CACHE);
            let cached = await cache.match(request, { ignoreVary: true });
            if (!cached) for (const key of await caches.keys()) {
                if (key.startsWith(`${PREFIX}assets:`) && key !== ASSET_CACHE) {
                    cached = await (await caches.open(key)).match(request, { ignoreVary: true });
                    if (cached) break;
                }
            }
            if (cached) return cached;
            const response = await fetch(request);
            if (response.ok) await cache.put(request, response.clone());
            return response;
        })());
    }
});
