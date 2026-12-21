const { test } = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");
const source = fs.readFileSync(path.resolve(__dirname, "../cloud-sync.js"), "utf8");
const sessionKey = "starbud-cloud-session-v1";
const version = "2026-12-01T12:00:00.123456+00:00";
const wallet = {start:"2026-12-01",rates:[{week:"2026-11-30",amount:3000}],expenses:[]};
const sample = {id:"a",name:"故事书",amount:350,photo:"data:image/jpeg;base64,dGVzdA=="};
const changed = {...wallet,expenses:[sample]};

function setup(data) {
  const rows = new Map();
  if (data) rows.set("A", {data, updated_at:version});
  const auth = id => ({user:{id},access_token:"test-"+id,refresh_token:"refresh-"+id});
  const storage = new Map([[sessionKey,JSON.stringify(auth("A"))]]);
  const listeners = {};
  const window = {
    addEventListener:(name,cb)=>{ listeners[name]=cb; },
    dispatchEvent:()=>{}
  };
  const requests = [];
  const mock = {rows,storage,requests, listeners, refreshes:0};
  const fetch = async (path, options) => {
    const url = new URL(path);
    assert.equal(options.cache,"no-store");
    if (url.pathname === "/auth/v1/token") {
      if (url.searchParams.get("grant_type")==="refresh_token") {
        mock.refreshes++;
        if (mock.expired) return Response.json({}, {status:401});
        return Response.json({...auth("A"), access_token:"renewed-A"});
      }
      return Response.json(auth("B"));
    }
    const user = options.headers.Authorization.slice(-1);
    const method = options.method || "GET";
    requests.push([user,method]);
    if (mock.offline) throw Error("offline");
    if (mock.renew && options.headers.Authorization !== "Bearer renewed-A") return Response.json({}, {status:401});
    const q = url.searchParams;
    const row = rows.get(user);
    if (method !== "POST") assert.equal(q.get("user_id"),"eq."+user);
    if (method === "GET") {
      if (mock.readWait) await mock.readWait;
      if (mock.badData) return Response.json([{data:null}]);
      return Response.json(row ? [row] : []);
    }
    assert.equal(options.headers.Prefer,"return=representation");
    assert.equal(q.get("select"),"updated_at");
    const body = JSON.parse(options.body);
    if (method === "PATCH") {
      if (mock.onPatch) mock.onPatch(row);
      if (!row || q.get("updated_at") !== "eq."+row.updated_at) return Response.json([]);
      assert.notEqual(row.updated_at,body.updated_at);
    } else {
      assert.equal(method,"POST");
      assert.equal(user,body.user_id);
      if (row || mock.insertConflict) return Response.json({}, {status:409});
    }
    rows.set(user,{data:body.data,updated_at:body.updated_at});
    return Response.json([{updated_at:body.updated_at}]);
  };
  const localStorage = {
    getItem:key => storage.get(key),
    setItem:(key,value) => storage.set(key,value),
    removeItem:key => storage.delete(key)
  };
  const timers = new Set();
  const context = {
    window, localStorage, structuredClone, fetch, CustomEvent:class {},
    setTimeout(fn) { timers.add(fn); return fn; }, clearTimeout(fn) { timers.delete(fn); }
  };
  vm.runInNewContext(source,context);
  return {...{cloud:window.starbudCloud,timers},mock};
}

test("成长档案和账本互相保留，普通读取和浏览器存储均不含账本照片",async()=>{
  const {cloud,mock}=setup({profile:{name:"小米"},extra:true,allowance:wallet});
  const initial=await cloud.pullAllowance();
  assert.deepEqual(structuredClone(initial.book),wallet);
  const result=await cloud.saveAllowance(changed,initial.version);
  assert.notEqual(result.version,version);
  const growth=await cloud.pull();
  assert.deepEqual(structuredClone(growth.data),{profile:{name:"小米"},extra:true});
  await cloud.push({profile:{name:"小星"},allowance:wallet});
  assert.deepEqual(mock.rows.get("A").data,{profile:{name:"小星"},extra:true,allowance:changed});
  assert(![...mock.storage.values()].some(text=>text.includes("image/jpeg")));
});

test("无家庭行时创建，首次同时写入冲突不执行覆盖",async()=>{
  const {cloud,mock}=setup();
  const initial=await cloud.pullAllowance();
  assert.equal(initial.book,null);
  assert.equal(initial.version,null);
  mock.insertConflict=true;
  await assert.rejects(cloud.saveAllowance(wallet,null),{code:"CONFLICT"});
  mock.insertConflict=false;
  await cloud.saveAllowance(wallet,null);
  assert.deepEqual(mock.rows.get("A").data,{allowance:wallet});
  await cloud.push({stars:5});
  assert.deepEqual(mock.rows.get("A").data,{allowance:wallet,stars:5});
});

test("过期版本与读取后并发改动都不能覆盖云端新账本",async()=>{
  const {cloud,mock}=setup({stars:2,allowance:wallet});
  await assert.rejects(cloud.saveAllowance(changed,"old"),{code:"CONFLICT"});
  assert.deepEqual(mock.requests,[["A","GET"]]);
  mock.onPatch=row=>{row.updated_at="2026-12-02T10:00:00Z";row.data.allowance=changed;};
  await assert.rejects(cloud.saveAllowance(wallet,version),{code:"CONFLICT"});
  assert.deepEqual(mock.rows.get("A").data,{stars:2,allowance:changed});
  mock.onPatch=row=>{row.updated_at="2026-12-03T10:00:00Z";row.data.allowance=wallet;};
  await assert.rejects(cloud.push({stars:4}),{code:"CONFLICT"});
  assert.deepEqual(mock.rows.get("A").data,{stars:2,allowance:wallet});
});

test("离线或异常响应不误判成空行",async()=>{
  const {cloud,mock}=setup({stars:2,allowance:wallet});
  mock.offline=true;
  await assert.rejects(cloud.saveAllowance(changed,version),/网络/);
  assert(cloud.isSignedIn());
  mock.offline=false;
  mock.badData=true;
  await assert.rejects(cloud.push({stars:4}),/读取异常/);
  assert.deepEqual(mock.requests,[["A","GET"],["A","GET"]]);
});

test("退出后拒绝旧写入、取消定时推送；未登录成长台保持原本地行为",async()=>{
  const {cloud,mock,timers}=setup({stars:2,allowance:wallet});
  cloud.schedulePush({stars:9});
  assert.equal(timers.size,1);
  const gate=Promise.withResolvers();
  mock.readWait=gate.promise;
  const write=cloud.saveAllowance(changed,version);
  await new Promise(resolve=>setImmediate(resolve));
  cloud.signOut();
  assert.equal(timers.size,0);
  assert.equal(await cloud.pull(),null);
  await cloud.push({stars:3});
  await assert.rejects(cloud.pullAllowance(),{code:"AUTH"});
  await cloud.signIn("test@example.invalid","dummy");
  gate.resolve();
  await assert.rejects(write,{code:"AUTH"});
  assert.deepEqual(mock.requests,[["A","GET"]]);
  assert.equal(mock.rows.has("B"),false);
  assert.equal(mock.rows.get("A").data.stars,2);
});

test("并发请求共享刷新，刷新失效后清除会话",async()=>{
  const {cloud,mock}=setup({stars:2,allowance:wallet});
  mock.renew=true;
  await Promise.all([cloud.pull(),cloud.pullAllowance()]);
  assert.equal(mock.refreshes,1);
  const old=setup({stars:2});
  old.mock.renew=true;
  old.mock.expired=true;
  await assert.rejects(old.cloud.pullAllowance(),{code:"AUTH"});
  assert(!old.cloud.isSignedIn());
  assert(!old.mock.storage.has(sessionKey));
});

test("其他标签页改换账号，失效当前页但不清除新账号",async()=>{
  const {cloud,mock}=setup({stars:2});
  mock.storage.set(sessionKey,JSON.stringify({user:{id:"B"},access_token:"test-B"}));
  mock.listeners.storage({key:sessionKey});
  await assert.rejects(cloud.saveAllowance(wallet,null),{code:"AUTH"});
  assert.equal(JSON.parse(mock.storage.get(sessionKey)).user.id,"B");
  assert(!mock.requests.length);
});
