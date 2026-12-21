const CACHE_NAME = "starbud-v6";
const APP_FILES = [
  "./", "./index.html", "./styles.css?v=4", "./cloud-sync.js?v=6", "./app.js?v=6",
  "./manifest.webmanifest", "./app-icon.svg", "./wallet.html", "./wallet.css?v=6",
  "./wallet.js?v=6", "./allowance-ledger.js?v=6", "./assets/ice-palace.webp", "./assets/ice-crown.svg"
];

// 使用注册目录，兼容 GitHub Pages 子路径。只接受列出的完整 URL，避免误存含凭证的查询参数。
const absolute = path => new URL(path, self.registration.scope).href;
const files = APP_FILES.map(absolute);
const cacheKeys = new Map(files.map(url => [url, url]));
cacheKeys.set(absolute("./?v=6"), absolute("./"));
cacheKeys.set(absolute("./wallet.html?version=6"), absolute("./wallet.html"));

self.addEventListener("install", event => {
  const requests = files.map(url => new Request(url, {
    cache: "reload", redirect: "error", credentials: "omit", mode: "same-origin"
  }));
  event.waitUntil(caches.open(CACHE_NAME)
    .then(cache => cache.addAll(requests))
    .then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => /^starbud-v\d+$/.test(key) && key !== CACHE_NAME)
      .map(key => caches.delete(key))
  )).then(() => self.clients.claim()));
});

self.addEventListener("fetch", event => {
  const { request } = event;
  const key = cacheKeys.get(request.url);
  if (!key || request.method !== "GET" || request.headers.has("authorization") ||
      request.headers.has("apikey") || request.headers.has("range")) return;

  const network = fetch(request);
  // 缓存失败不影响在线使用。错误页、跳转和私有响应不可替换上次成功的文件。
  event.waitUntil(network.then(response => {
    if (response.status !== 200 || response.redirected ||
        /\b(no-store|private)\b/i.test(response.headers.get("cache-control") || "")) return;
    const copy = response.clone();
    return caches.open(CACHE_NAME).then(cache => cache.put(key, copy));
  }).catch(() => {}));

  event.respondWith(network.catch(async error => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(key);
    if (!cached) throw error;
    return cached;
  }));
});
