const CACHE_NAME = "starbud-v10";
const APP_FILES = [
  "./", "./index.html", "./styles.css?v=8", "./cloud-sync.js?v=10", "./app.js?v=10",
  "./manifest.webmanifest", "./app-icon.svg", "./wallet.html", "./wallet.css?v=8",
  "./wallet.js?v=10", "./wallet-cover.js?v=7", "./allowance-ledger.js?v=6",
  "./assets/ice-palace.webp", "./assets/ice-crown.svg"
];

// 使用注册目录，兼容 GitHub Pages 子路径。只接受列出的完整 URL，避免误存含凭证的查询参数。
const absolute = path => new URL(path, self.registration.scope).href;
const files = APP_FILES.map(absolute);
const cacheKeys = new Map(files.map(url => [url, url]));
const wallet = absolute("./wallet.html");
cacheKeys.set(absolute("./?v=6"), absolute("./"));
cacheKeys.set(absolute("./?v=8"), absolute("./"));
cacheKeys.set(absolute("./?v=9"), absolute("./"));
cacheKeys.set(absolute("./?v=10"), absolute("./"));
cacheKeys.set(absolute("./wallet.html?version=6"), wallet);
cacheKeys.set(absolute("./wallet.html?version=7"), wallet);
cacheKeys.set(absolute("./wallet.html?version=8"), wallet);
cacheKeys.set(absolute("./wallet.html?version=9"), wallet);
cacheKeys.set(absolute("./wallet.html?version=10"), wallet);
cacheKeys.set(absolute("./wallet.html?version=10&mode=device"), wallet);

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
  // 账本入口的片段只供页面使用。保留完整查询参数做白名单检查。
  const [resource] = request.url.split("#", 1);
  const key = cacheKeys.get(resource);
  if (!key || request.method !== "GET" || request.headers.has("authorization") ||
      request.headers.has("apikey") || request.headers.has("range")) return;

  const hasFragment = resource !== request.url;
  if (hasFragment && key !== wallet) return;
  const network = fetch(hasFragment ? new Request(resource, {
    credentials: "omit", mode: "same-origin", redirect: "error", referrerPolicy: "no-referrer"
  }) : request);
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
