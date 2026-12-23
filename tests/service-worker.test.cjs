const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");

const source = fs.readFileSync(require.resolve("../service-worker.js"), "utf8");
const scope = "https://family.example/project/";
const url = file => new URL(file, scope).href;
const expected = [
  "./", "./index.html", "./styles.css?v=8", "./cloud-sync.js?v=10", "./app.js?v=10",
  "./manifest.webmanifest", "./app-icon.svg", "./wallet.html", "./wallet.css?v=8",
  "./wallet.js?v=10", "./wallet-cover.js?v=7", "./allowance-ledger.js?v=6",
  "./assets/ice-palace.webp", "./assets/ice-crown.svg"
].map(url);
const aliases = [
  ["./?v=6", "./"],
  ["./?v=8", "./"],
  ["./?v=9", "./"],
  ["./?v=10", "./"],
  ["wallet.html?version=10", "wallet.html"],
  ["wallet.html?version=10&mode=device", "wallet.html"],
  ["wallet.html?version=9", "wallet.html"],
  ["wallet.html?version=8", "wallet.html"],
  ["wallet.html?version=6", "wallet.html"],
  ["wallet.html?version=7", "wallet.html"]
];

function worker() {
  const handlers = {}, stored = new Map(), calls = [];
  const mock = {
    stored, calls,
    async network() { throw Error("offline"); },
    async install(requests) {
      for (const request of requests) {
        assert.equal(request.mode, "same-origin");
        assert.equal(request.credentials, "omit");
        assert.equal(request.redirect, "error");
        assert.equal(request.cache, "reload");
        stored.set(request.url, new Response("cached " + request.url));
      }
    },
    async put(key, response) { stored.set(key, response); },
    async dispatch(type, path, init) {
      const pending = [];
      let result;
      handlers[type]({
        request: path && new Request(url(path), init),
        waitUntil(promise) { pending.push(promise); },
        respondWith(promise) { result = promise; }
      });
      await Promise.all(pending);
      return result;
    }
  };
  vm.runInNewContext(source, {
    URL, Request,
    self: {
      registration: { scope },
      addEventListener(name, fn) { handlers[name] = fn; },
      skipWaiting() { calls.push("skipWaiting"); },
      clients: { claim() { calls.push("claim"); } }
    },
    caches: {
      async open(name) {
        assert.equal(name, "starbud-v10");
        return {
          addAll: mock.install,
          put: mock.put,
          async match(key) { return stored.get(key)?.clone(); }
        };
      },
      async keys() { return ["starbud-v1", "starbud-v5", "starbud-v6", "starbud-v7", "starbud-v8", "starbud-v9", "starbud-v10", "starbud-vault", "notes-v5"]; },
      async delete(key) { calls.push("delete " + key); }
    },
    fetch(request) { calls.push(request.url); return mock.network(request); }
  });
  return mock;
}

test("在项目子目录预缓存完整清单，仅清理旧版星芽缓存", async () => {
  const sw = worker();
  await sw.dispatch("install");
  assert.deepEqual([...sw.stored.keys()], expected);
  await sw.dispatch("activate");
  assert.deepEqual(sw.calls, ["skipWaiting", "delete starbud-v1", "delete starbud-v5", "delete starbud-v6", "delete starbud-v7", "delete starbud-v8", "delete starbud-v9", "claim"]);
});

test("预缓存失败时不提前接管", async () => {
  const sw = worker();
  sw.install = async () => { throw Error("missing file"); };
  await assert.rejects(sw.dispatch("install"), /missing file/);
  assert.deepEqual(sw.calls, []);
});

test("所有静态文件离线时按原路径读取，强刷链接复用对应页面", async () => {
  const sw = worker();
  await sw.dispatch("install");
  for (const path of expected) {
    assert.equal(await (await sw.dispatch("fetch", path)).text(), "cached " + path);
  }
  for (const [link, canonical] of aliases) {
    assert.equal(await (await sw.dispatch("fetch", link)).text(), "cached " + url(canonical));
  }
  sw.stored.delete(url("wallet.js?v=10"));
  await assert.rejects(sw.dispatch("fetch", "wallet.js?v=10"), /offline/);
});

test("联网优先，强刷使用原请求，成功后只更新标准路径", async () => {
  const sw = worker();
  await sw.dispatch("install");
  sw.network = async request => new Response("online " + request.url);
  for (const [link, canonical] of aliases) {
    const result = await sw.dispatch("fetch", link);
    assert.equal(await result.text(), "online " + url(link));
    assert.equal(await sw.stored.get(url(canonical)).text(), "online " + url(link));
    assert.equal(sw.stored.has(url(link)), false);
  }
  assert.equal(sw.stored.size, expected.length);
});

test("账本片段不进入网络请求或缓存，离线使用同一份公开页面", async () => {
  for (const link of ["wallet.html", "wallet.html?version=7", "wallet.html?version=8", "wallet.html?version=9", "wallet.html?version=10&mode=device"]) {
    const sw = worker();
    await sw.dispatch("install");
    const privateLink = link + "#cover=sample";
    sw.network = async request => new Response(request.url);
    const response = await sw.dispatch("fetch", privateLink);
    assert.equal(await response.text(), url(link));
    assert.deepEqual([...sw.stored.keys()], expected);
    assert.equal(await sw.stored.get(url("wallet.html")).clone().text(), url(link));
    sw.network = async () => { throw Error("offline"); };
    assert.equal(await (await sw.dispatch("fetch", privateLink)).text(), url(link));
    assert.deepEqual(sw.calls, ["skipWaiting", url(link), url(link)]);
  }
});

test("第三方、接口、其他目录、未知参数、认证、分段和非 GET 请求交回浏览器", async () => {
  const sw = worker();
  for (const [path, init] of [
    ["https://another.example/project/wallet.html"], ["https://example.supabase.co/auth/v1/token"],
    ["/wallet.html"], ["auth/v1/user"], ["rest/v1/family_state"], ["wallet.html?code=sample"],
    ["./?v=6&code=sample"], ["wallet.js?v=5"], ["wallet.html", { method: "POST" }],
    ["wallet.html?version=7&code=sample#cover=sample"], ["wallet-cover.js?v=7#cover=sample"],
    ["wallet.html#cover=sample", { headers: { Authorization: "Bearer sample" } }],
    ["assets/private-cover.bin"], ["wallet.js?v=6"],
    ["wallet.html", { headers: { Authorization: "Bearer sample" } }],
    ["wallet.html", { headers: { apikey: "sample" } }],
    ["./", { headers: { Range: "bytes=1-5" } }]
  ]) assert.equal(await sw.dispatch("fetch", path, init), undefined);
  assert.deepEqual(sw.calls, []);
  assert.equal(sw.stored.size, 0);
});

test("错误、私有、重定向响应及写入失败不会污染离线文件或阻断网络返回", async () => {
  const sw = worker();
  await sw.dispatch("install");
  const original = sw.stored.get(url("wallet.html"));
  for (const response of [
    new Response("failed", { status: 500 }),
    new Response("personal", { headers: { "Cache-Control": "private, max-age=30" } }),
    new Response("personal", { headers: { "Cache-Control": "no-store" } }),
    Object.defineProperty(new Response("redirect"), "redirected", { value: true })
  ]) {
    sw.network = async () => response;
    assert.equal(await sw.dispatch("fetch", "wallet.html"), response);
    assert.equal(sw.stored.get(url("wallet.html")), original);
  }
  sw.put = async () => { throw Error("full"); };
  sw.network = async () => new Response("working");
  assert.equal(await (await sw.dispatch("fetch", "wallet.html")).text(), "working");
  assert.equal(sw.stored.get(url("wallet.html")), original);
});
