// 会場の電波が悪くても開けるように、一度読んだファイルを端末に残しておく。
// つながるときは必ず新しいものを取りに行き、だめなら残してあるものを使う。
const CACHE = 'seat-draw';
const FILES = [
  './', 'reception.html', 'css/style.css', 'css/invite.css',
  ...['invite', 'cheers', 'seatmap', 'reception', 'ui', 'seal', 'seating', 'state'].map((n) => `js/${n}.js`),
  'data/invites.json', 'data/reception.json', 'img/ball.svg',
  ...['icon', 'cat-serve', 'star-ball', 'star', 'bear', 'girl-run', 'girl-swing', 'blob-crown', 'balloon', 'dog', 'frog-sleep'].map((n) => `img/${n}.png`),
];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(e.request, { cache: 'no-cache', signal: AbortSignal.timeout(5000) });
      if (res.ok) await cache.put(e.request, res.clone());
      return res;
    } catch {
      return (await cache.match(e.request, { ignoreSearch: true })) ?? Response.error();
    }
  })());
});
