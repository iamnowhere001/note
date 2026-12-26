/* note 离线壳 Service Worker：预缓存构建清单（限并发，核心壳必需、单资源失败不阻塞安装），导航网络优先回退壳，静态资源缓存优先 */
const BUILD = '__SW_BUILD__';
const CACHE = `note-shell-${BUILD}`;
const SHELL = '/index.html';
const CORE = ['/', SHELL];
/** 预缓存并发上限：首次打开 / 发版更新时不与首屏资源抢带宽 */
const PRECACHE_CONCURRENCY = 4;

async function cacheOne(cache, url, required) {
  try {
    const cached = await cache.match(url);
    if (cached) return;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`precache failed: ${url}`);
    await cache.put(url, res);
  } catch (err) {
    // 核心壳失败则安装失败（保留旧版本 SW）；其余资源留给运行时缓存补齐
    if (required) throw err;
  }
}

async function precacheLimited(cache, urls, limit) {
  let next = 0;
  const worker = async () => {
    while (next < urls.length) {
      const url = urls[next];
      next += 1;
      await cacheOne(cache, url, false);
    }
  };
  const workers = Array.from({ length: Math.min(limit, urls.length) }, worker);
  await Promise.all(workers);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const res = await fetch('/sw-assets.json', { cache: 'no-store' });
      if (!res.ok) throw new Error('sw-assets unavailable');
      const manifest = await res.json();
      const assets = Array.isArray(manifest.assets) ? manifest.assets : [];
      const cache = await caches.open(CACHE);
      const core = Array.from(new Set(CORE));
      for (const url of core) await cacheOne(cache, url, true);
      const rest = Array.from(new Set([...assets, SHELL])).filter((url) => !core.includes(url));
      await precacheLimited(cache, rest, PRECACHE_CONCURRENCY);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((key) => key.startsWith('note-shell-') && key !== CACHE).map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const res = await fetch(req);
          if (res.ok) {
            const cache = await caches.open(CACHE);
            await cache.put(SHELL, res.clone());
          }
          return res;
        } catch {
          const cached = await caches.match(SHELL);
          return cached || Response.error();
        }
      })(),
    );
    return;
  }

  event.respondWith(
    (async () => {
      const cached = await caches.match(req);
      if (cached) return cached;
      try {
        const res = await fetch(req);
        if (res.ok && res.type === 'basic') {
          const cache = await caches.open(CACHE);
          await cache.put(req, res.clone());
        }
        return res;
      } catch {
        return Response.error();
      }
    })(),
  );
});