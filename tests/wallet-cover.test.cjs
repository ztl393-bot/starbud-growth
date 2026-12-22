const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const {webcrypto, randomBytes} = require("node:crypto");

const source = fs.readFileSync(require.resolve("../wallet-cover.js"), "utf8");

// 模拟浏览器接口，用虚构内容核对独立的封面存储，不接触用户账本。
function browser(hash, files, download) {
  const img = {
    hidden:true, async decode() {}, removeAttribute(){ delete this.src; }
  };
  const ledger = {classList:new Set()};
  ledger.classList.remove = ledger.classList.delete;
  const location = {hash, pathname:"/starbud-growth/wallet.html", search:"?version=7"};
  const requests = [];
  const window = {addEventListener() {}};
  const indexedDB = {
    open(name) {
      assert.equal(name,"starbud-wallet-covers");
      const open = {result: {
        close(){},
        transaction(){
          const tx = {
            objectStore() {
              return {
                get(id){ return {result:files.get(id)}; },
                put(blob,id){ files.set(id,blob); return {result:id}; }
              };
            }
          };
          queueMicrotask(() => tx.oncomplete());
          return tx;
        }
      }};
      queueMicrotask(() => open.onsuccess());
      return open;
    }
  };
  vm.runInNewContext(source, {
    window, indexedDB, location, crypto:webcrypto, URL, Blob, Uint8Array, atob,
    document:{querySelector:selector => selector === "#ledger" ? ledger : img},
    history:{replaceState(state,title,target){
      assert.equal(target,location.pathname + location.search);
      location.hash="";
    }},
    fetch: async (target, options) => {
      requests.push(target);
      assert.equal(options.credentials,"omit");
      assert.equal(options.cache,"no-store");
      return new Response(download);
    }
  });
  return {cover:window.walletCover, requests, img, location};
}

test("普通链接不下载插画，当前浏览器的其他账号也不会显示本机封面", async () => {
  const files = new Map([["device",new Blob(["local"]) ]]);
  const {cover, requests, img} = browser("",files);
  assert.equal(cover.fromLink,false);
  await cover.show("other",assert.fail);
  assert.equal(img.hidden,true);
  await cover.show(null,assert.fail);
  assert.equal(img.hidden,false);
  cover.hide();
  assert.equal(img.hidden,true);
  assert.deepEqual(requests,[]);
});

test("私人链接去掉地址片段，仅保存当前账本的插画，再打开时可离线显示", async () => {
  const files = new Map();
  const raw = randomBytes(32);
  const nonce = randomBytes(12);
  const key = await webcrypto.subtle.importKey("raw",raw,"AES-GCM",false,["encrypt"]);
  const bytes = await webcrypto.subtle.encrypt({name:"AES-GCM",iv:nonce},key,Buffer.from("sample"));
  const link = "#cover=" + raw.toString("base64url");
  const {cover, requests, img, location} = browser(link,files,Buffer.concat([nonce,Buffer.from(bytes)]));
  assert.equal(location.hash,"");
  assert.equal(cover.fromLink,true);
  await cover.show(null,assert.fail);
  assert.equal(img.hidden,false);
  assert.deepEqual(requests,["./assets/wallet-cover-v1.bin"]);
  assert.equal(await files.get("device").text(),"sample");
  await cover.show("family",assert.fail);
  assert.equal(img.hidden,true);
  assert.equal(files.size,1);
  const offline = browser(link,files);
  await offline.cover.show(null,assert.fail);
  assert.equal(offline.img.hidden,false);
  assert.deepEqual(offline.requests,[]);
  offline.cover.hide();
});

test("插画下载异常不覆盖账本或旧封面", async () => {
  const files = new Map([["family:one",new Blob(["existing"])]]);
  const {cover,img} = browser("#cover=" + randomBytes(32).toString("base64url"),files,"unavailable");
  const messages = [];
  await cover.show(null, text => messages.push(text));
  assert.equal(img.hidden,true);
  assert.equal(messages.length,1);
  assert.equal(files.size,1);
  assert.equal(await files.get("family:one").text(),"existing");
});
