const {test} = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const source = fs.readFileSync(require.resolve("../cloud-sync.js"), "utf8");
const sessionKey = "starbud-cloud-session-v1";
const localPref = "starbud-wallet-local-preferred-v1";

function storage() {
  const values = new Map();
  return {
    getItem:key=>values.get(key) ?? null,
    setItem:(key,value)=>values.set(key,value),
    removeItem:key=>values.delete(key),
    all:()=>[...values.values()].join("")
  };
}
function client() {
  const localStorage = storage(), sessionStorage = storage(), calls = [];
  const window = {addEventListener(){}, dispatchEvent(){}};
  const state = {version:null, data:null};
  const request = async (url,options) => {
    const path=new URL(url).pathname;
    calls.push({path,options});
    assert.equal(options.credentials,"omit");
    assert.equal(options.cache,"no-store");
    assert.equal(options.redirect,"error");
    assert.equal(options.referrerPolicy,"no-referrer");
    const body = options.body && JSON.parse(options.body);
    if (path === "/v1/logout" || path === "/v1/family") {
      assert.equal(options.headers.Authorization,"Bearer synthetic");
      if (path === "/v1/logout") return Response.json({ok:true});
      if (state.expired) return Response.json({}, {status:401});
      if (options.method === "GET") return Response.json(state.data ? {data:state.data,updated_at:state.version} : null);
      assert.equal(options.method,"PUT");
      assert.equal(body.version,state.version);
      state.data=body.data;
      state.version=new Date((Date.parse(state.version) || 0)+1000).toISOString();
      return Response.json({updated_at:state.version});
    }
    assert.equal(options.method,"POST");
    const user={id:"synthetic-id",username:body.username};
    return Response.json({access_token:"synthetic", user, recovery_code:path==="/v1/login" ? undefined : "one-time-code"});
  };
  vm.runInNewContext(source,{window,fetch:request,localStorage,sessionStorage,CustomEvent:class {},structuredClone,clearTimeout});
  return {cloud:window.starbudCloud, localStorage,sessionStorage,calls,state};
}

test("用户名注册及找回只在当前页面返回恢复码，切到家庭不会覆盖本机账本", async()=>{
  const {cloud,localStorage,sessionStorage,calls}=client();
  localStorage.setItem(localPref,"1");
  const result=await cloud.signUp("小星星","test-password");
  assert.equal(result.recovery_code,"one-time-code");
  assert.equal(cloud.userEmail(),"小星星");
  assert.equal(localStorage.getItem(localPref),null);
  assert.equal(sessionStorage.getItem(sessionKey),null);
  assert.equal(JSON.parse(localStorage.getItem(sessionKey)).provider,"family");
  assert.doesNotMatch(localStorage.all(),/one-time-code|test-password/);
  cloud.signOut();
  await cloud.recover("小星星","one-time-code","second-password",false);
  assert.equal(localStorage.getItem(sessionKey),null);
  assert.ok(sessionStorage.getItem(sessionKey));
  assert.doesNotMatch(sessionStorage.all(),/one-time-code|second-password/);
  assert.deepEqual(calls.map(c=>c.path),["/v1/register","/v1/logout","/v1/recover"]);
  cloud.signOut();
  assert.equal(sessionStorage.getItem(sessionKey),null);
});

test("用户名家庭中成长档案和消费照片互相保留，旧版本不能覆盖新账本",async()=>{
  const {cloud,state,localStorage,sessionStorage}=client();
  await cloud.signIn("user_1","test-password");
  const book={rates:[],expenses:[{photo:"synthetic-photo"}]};
  const saved=await cloud.saveAllowance(book,null);
  await cloud.push({stars:3});
  assert.deepEqual(state.data,{stars:3,allowance:book});
  assert.deepEqual(structuredClone((await cloud.pull()).data),{stars:3});
  await assert.rejects(cloud.saveAllowance({...book,expenses:[]},saved.version),{code:"CONFLICT"});
  assert.deepEqual(structuredClone((await cloud.pullAllowance()).book),book);
  assert.doesNotMatch(localStorage.all()+sessionStorage.all(),/synthetic-photo/);
});

test("家庭会话失效后清除登录状态，不经旧邮箱服务续期",async()=>{
  const {cloud,state,localStorage,calls}=client();
  await cloud.signIn("user_1","test-password");
  state.expired=true;
  await assert.rejects(cloud.pullAllowance(),{code:"AUTH"});
  assert.equal(cloud.isSignedIn(),false);
  assert.equal(localStorage.getItem(sessionKey),null);
  assert.deepEqual(calls.map(c=>c.path),["/v1/login","/v1/family","/v1/logout"]);
});
