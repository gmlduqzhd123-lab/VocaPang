// 인터넷이 있으면 항상 새 파일을 쓰고, 없을 때만 저장해 둔 파일을 쓴다.
// 같은 주소의 다른 앱과 캐시 저장소를 함께 쓰므로 이 앱의 캐시만 지운다.
const CACHE = 'vocapang-v1';
const CACHE_PREFIX = 'vocapang-v';
const CORE = ['./', './index.html', './manifest.webmanifest', './ys-install.js', './ys-qr.js', './qr.svg', './icons/icon-192.png'];

self.addEventListener('install', event => {
    event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
    event.waitUntil(caches.keys()
        .then(keys => Promise.all(keys.filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE).map(key => caches.delete(key))))
        .then(() => self.clients.claim()));
});

// 첫 방문에서 서비스 워커보다 먼저 받은 파일 목록을 화면이 알려 준다. 빌드하면 파일 이름이 바뀌므로 여기에 적어 두지 않는다.
self.addEventListener('message', event => {
    const urls = (event.data?.urls ?? []).filter(url => url.startsWith(self.registration.scope));
    event.waitUntil(caches.open(CACHE).then(cache => Promise.allSettled(urls.map(url => cache.add(url)))));
});

self.addEventListener('fetch', event => {
    const { request } = event;
    if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
    event.respondWith(fetch(request).then(response => {
        if (response.ok) {
            const copy = response.clone();
            event.waitUntil(caches.open(CACHE).then(cache => cache.put(request, copy)));
        }
        return response;
    }).catch(async () => {
        const cache = await caches.open(CACHE);
        const saved = await cache.match(request, { ignoreSearch: true });
        if (saved) return saved;
        // Vary: Origin을 보내는 호스트에서는 crossorigin 모듈 요청과 첫 방문의
        // cache.add(url) 요청이 다르다. 이 앱의 정적 파일만 원래 URL 키로도 찾는다.
        if (['script', 'style', 'font', 'image'].includes(request.destination)) {
            return await cache.match(request.url, { ignoreSearch: true }) ?? Response.error();
        }
        if (request.mode === 'navigate') return await cache.match('./index.html') ?? Response.error();
        return Response.error();
    }));
});
