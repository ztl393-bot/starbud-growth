const STARBUD_DEFAULT_CLOUD = { url: "https://bhejmpgnetzkryezyftp.supabase.co", anonKey: "sb_publishable_c3mQaQrjaVcdEUTWwdsQLA_TylYoAHv" };
const FAMILY_API = "https://starbud-family-sync.ztl393.chatgpt.site/v1/";
const FAMILY_DIRECT = FAMILY_API.replace("/v1/","/mobile/wallet.html?version=9");
class StarbudCloudSync {
  constructor() {
    this.storageKey = "starbud-cloud-config-v1";
    this.sessionKey = "starbud-cloud-session-v1";
    this.config = this.read(this.storageKey) || STARBUD_DEFAULT_CLOUD;
    this.tabOnly = false;
    this.session = this.read(this.sessionKey);
    try {
      const tab = JSON.parse(sessionStorage.getItem(this.sessionKey));
      if (tab?.access_token && tab.user?.id) {
        this.session = tab;
        this.tabOnly = true;
      }
    } catch {}
    this.generation = 0;
    this.writes = Promise.resolve();
    this.pushTimer = null;
    this.refreshing = null;

    // 其他标签页切换家庭时，当前页面不能把旧家庭的记录写入新账号。
    window.addEventListener("storage", event => {
      if (this.tabOnly) return;
      if (event.key !== this.sessionKey && event.key !== this.storageKey && event.key !== null) return;
      const next = this.read(this.sessionKey);
      if (event.key === this.sessionKey && next?.user?.id && next.user.id === this.session?.user?.id) {
        this.session = next;
      } else if (this.session) {
        this.invalidate();
        this.notify("家庭账号已变更，请刷新页面后重新登录");
      }
    });
  }
  read(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  }
  isConfigured() { return Boolean(this.config.url && this.config.anonKey); }
  isSignedIn() { return Boolean(this.session?.access_token && this.session?.user?.id); }
  userEmail() { return this.session?.user?.username || this.session?.user?.email || ""; }
  notify(detail) { window.dispatchEvent(new CustomEvent("cloud-error", {detail})); }
  invalidate() {
    clearTimeout(this.pushTimer);
    this.generation++;
    this.session = null;
    this.refreshing = null;
  }
  signOut() {
    const current = this.session;
    this.invalidate();
    if (current?.provider === "family") {
      this.send(FAMILY_API + "logout", {
        method:"POST", credentials:"omit", redirect:"error", referrerPolicy:"no-referrer",
        keepalive:true, headers:{Authorization:"Bearer " + current.access_token}
      }).catch(() => {});
    }
    try { sessionStorage.removeItem(this.sessionKey); } catch {}
    if (!this.tabOnly && (!current || this.read(this.sessionKey)?.access_token === current.access_token)) {
      localStorage.removeItem(this.sessionKey);
    }
    this.tabOnly = false;
  }
  rememberSession(session, remember) {
    this.invalidate();
    this.tabOnly = !remember;
    this.session = session;
    try {
      if (remember) {
        localStorage.setItem(this.sessionKey,JSON.stringify(session));
        if (typeof sessionStorage !== "undefined") sessionStorage.removeItem(this.sessionKey);
      } else {
        localStorage.removeItem(this.sessionKey);
        sessionStorage.setItem(this.sessionKey,JSON.stringify(session));
      }
    } catch {
      this.notify("浏览器不允许保存登录状态，关闭页面后需要重新登录。");
    }
  }
  configure(url, anonKey) {
    const config = {url:url.trim().replace(/\/$/, ""), anonKey:anonKey.trim()};
    if (this.config.url !== config.url || this.config.anonKey !== config.anonKey) this.signOut();
    this.config = config;
    localStorage.setItem(this.storageKey, JSON.stringify(config));
  }
  headers(auth = false) {
    const headers = {apikey:this.config.anonKey, "Content-Type":"application/json"};
    if (auth && this.session?.access_token) headers.Authorization = "Bearer " + this.session.access_token;
    return headers;
  }
  authError() {
    return Object.assign(new Error("请重新登录家庭账号"), {code:"AUTH"});
  }
  check(generation) {
    if (this.generation !== generation || !this.isSignedIn()) throw this.authError();
    return this.session.user.id;
  }
  async send(url, options) {
    try {
      const signal = typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined;
      return await fetch(url, {...options, signal, cache:"no-store"});
    } catch {
      throw Object.assign(new Error("无法连接云端，请检查网络后重试"),{code:"NETWORK"});
    }
  }
  connectionError() {
    const offline=typeof navigator!=="undefined" && navigator.onLine===false;
    return Object.assign(new Error(offline ? "当前设备已离线，联网后请重试。" :
      "没能连上家庭服务。微信内可点右上角「…」用浏览器打开，或换用 Wi-Fi 后重试。"),{code:"NETWORK"});
  }
  offerDirect(container,error) {
    if (error?.code!=="NETWORK" || typeof location==="undefined" || location.origin!=="https://ztl393-bot.github.io") return;
    const link=document.createElement("a");
    link.href=FAMILY_DIRECT;
    link.textContent="打开家庭账本直连入口";
    link.referrerPolicy="no-referrer";
    link.style.cssText="display:block;margin-top:8px;color:#285abd;text-decoration:underline;font-weight:bold";
    container.append(link);
  }
  async familyFetch(path,options,generation,retry=true) {
    for(let step=0;step<2;step++){
      if (step) await new Promise(done=>setTimeout(done,500));
      if (this.generation!==generation) throw this.authError();
      try {
        const response=await this.send(FAMILY_API+path,options);
        if (step===0 && retry && [502,503,504].includes(response.status)) continue;
        return response;
      } catch (error) {
        if (error.code!=="NETWORK") throw error;
        if (step || !retry || (typeof navigator!=="undefined" && navigator.onLine===false)) throw this.connectionError();
      }
    }
  }
  async auth(path, email, password, remember = true) {
    if (!this.isConfigured()) throw new Error("请先填写 Supabase 项目地址和公开密钥");
    const generation = this.generation;
    const response = await this.send(this.config.url + "/auth/v1/" + path, {
      method:"POST", headers:this.headers(), body:JSON.stringify({email,password})
    });
    const data = await response.json();
    if (generation !== this.generation) throw this.authError();
    if (!response.ok) throw new Error(data.msg || data.error_description || data.message || "登录失败");
    if (data.access_token && data.user?.id) {
      this.rememberSession(data, remember);
    }
    return data;
  }
  signUp(username,password,remember=true) {
    return this.familyAuth("register",{username,password},remember);
  }
  signIn(identifier,password,remember=true) {
    if (identifier.includes("@")) return this.auth("token?grant_type=password",identifier,password,remember);
    return this.familyAuth("login",{username:identifier,password},remember);
  }
  recover(username,recovery_code,password,remember=true) {
    return this.familyAuth("recover",{username,recovery_code,password},remember);
  }
  async familyAuth(action,body,remember) {
    const generation = this.generation;
    // 同一次注册或换密只生成一次随机标识。丢失回复后重试时不重复注册或轮换恢复码。
    if (action!=="login" && globalThis.crypto?.getRandomValues) {
      body.attempt=Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,"0")).join("");
    }
    const fromPages=typeof location!=="undefined" && location.origin==="https://ztl393-bot.github.io";
    const response = await this.familyFetch(action, {
      method:"POST",credentials:"omit",redirect:"error",referrerPolicy:"no-referrer",
      headers:{"Content-Type":fromPages ? "text/plain;charset=UTF-8" : "application/json"},body:JSON.stringify(body)
    },generation,action==="login" || Boolean(body.attempt));
    const data = await response.json().catch(() => null);
    if (generation !== this.generation) throw this.authError();
    if (!response.ok) throw new Error(data?.message || "家庭账号服务暂时不可用，请稍后重试");
    if (!data?.access_token || !data.user?.id || !data.user.username ||
        (action !== "login" && !data.recovery_code)) throw new Error("家庭登录响应不完整，请稍后重试");
    // 恢复码仅返回给本次确认界面。不得写入会话存储、账号档案或账本。
    const session = {provider:"family", user:data.user, access_token:data.access_token, expires_at:data.expires_at};
    this.rememberSession(session,remember);
    try { localStorage.removeItem("starbud-wallet-local-preferred-v1"); } catch {}
    return data;
  }
  async familyRequest(generation, body) {
    this.check(generation);
    const options = {
      method:body ? "PUT" : "GET", credentials:"omit",redirect:"error",referrerPolicy:"no-referrer",
      headers:{Authorization:"Bearer " + this.session.access_token}
    };
    if (body) {
      options.headers["Content-Type"]="application/json";
      options.body=JSON.stringify(body);
    }
    let response;
    try {
      response=await this.familyFetch("family",options,generation,!body);
    } catch (error) {
      if (!body || error.code!=="NETWORK") throw error;
      // 写入成功但手机没有收到回执时先核对同一家庭的最新记录，避免重复扣款。
      const current=await this.familyRequest(generation);
      this.check(generation);
      if ((current?.updated_at ?? null)!==body.version) {
        if (current && JSON.stringify(current.data)===JSON.stringify(body.data)) return current;
        throw this.conflict();
      }
      response=await this.familyFetch("family",options,generation,false);
    }
    this.check(generation);
    if(response.status===401) {
      this.signOut();
      this.notify("登录已失效，请重新登录家庭账号");
      throw this.authError();
    }
    if(response.status===409) throw this.conflict();
    if(response.status===413) throw new Error("家庭账本已达容量上限，请缩小照片后再试");
    if(!response.ok) throw new Error("家庭同步暂时失败，请稍后重试");
    const row = await response.json();
    this.check(generation);
    if(row===null && !body) return null;
    if(!row?.updated_at || !Number.isFinite(Date.parse(row.updated_at)) ||
       (!body && (!row.data || typeof row.data!=="object" || Array.isArray(row.data)))) throw new Error("家庭数据读取异常");
    return row;
  }
  async refresh(generation = this.generation) {
    const userId = this.check(generation);
    if (this.refreshing) return this.refreshing;
    if (!this.session.refresh_token) {
      this.signOut();
      throw this.authError();
    }
    const pending = (async () => {
      const response = await this.send(this.config.url + "/auth/v1/token?grant_type=refresh_token", {
        method:"POST", headers:this.headers(), body:JSON.stringify({refresh_token:this.session.refresh_token})
      });
      const data = await response.json().catch(() => null);
      this.check(generation);
      if (!response.ok) {
        if (response.status === 400 || response.status === 401) {
          this.signOut();
          throw this.authError();
        }
        throw new Error("暂时无法更新登录状态，请稍后重试");
      }
      if (!data?.access_token || data.user?.id !== userId) throw this.authError();
      (this.tabOnly ? sessionStorage : localStorage).setItem(this.sessionKey, JSON.stringify(data));
      this.session = data;
    })();
    this.refreshing = pending;
    try { await pending; }
    finally { if (this.refreshing === pending) this.refreshing = null; }
  }
  async request(path, options = {}, generation = this.generation) {
    this.check(generation);
    const send = () => this.send(this.config.url + "/rest/v1/" + path, {
      ...options, headers:{...this.headers(true), ...options.headers}
    });
    const token = this.session.access_token;
    let response = await send();
    this.check(generation);
    if (response.status === 401) {
      if (this.session.access_token === token) await this.refresh(generation);
      this.check(generation);
      response = await send();
      this.check(generation);
    }
    if (response.status === 401) {
      this.signOut();
      throw this.authError();
    }
    if (response.status === 409) throw this.conflict();
    if (response.status === 413) throw new Error("云端记录过大，请缩小照片后重试");
    if (!response.ok) throw new Error("云同步失败 (" + response.status + ")");
    const result = response.status === 204 ? null : await response.json();
    this.check(generation);
    return result;
  }

  // 成长记录与零用钱共用同一行，所有写入先读取最新内容，再按版本有条件地写回。
  conflict() {
    return Object.assign(new Error("云端数据已变更，请刷新后再试"), {code:"CONFLICT"});
  }
  async family(generation) {
    if (this.session?.provider==="family") return this.familyRequest(generation);
    const user = encodeURIComponent(this.check(generation));
    const rows = await this.request("family_state?user_id=eq." + user + "&select=data,updated_at&limit=1", {}, generation);
    if (Array.isArray(rows) && !rows.length) return null;
    const row = rows?.[0];
    if (!Array.isArray(rows) || rows.length !== 1 || !row?.data || typeof row.data !== "object" ||
        Array.isArray(row.data) || !Number.isFinite(Date.parse(row.updated_at))) {
      throw new Error("家庭数据读取异常，请稍后重试");
    }
    return row;
  }
  async store(data, version, generation) {
    if (this.session?.provider==="family") {
      const row = await this.familyRequest(generation,{data,version:version ?? null});
      return row.updated_at;
    }
    const userId = this.check(generation);
    const updated_at = new Date(Math.max(Date.now(), version ? Date.parse(version) + 1 : 0)).toISOString();
    const where = version ? "&user_id=eq." + encodeURIComponent(userId) + "&updated_at=eq." + encodeURIComponent(version) : "";
    const rows = await this.request("family_state?select=updated_at" + where, {
      method:version ? "PATCH" : "POST",
      headers:{Prefer:"return=representation"},
      body:JSON.stringify(version ? {data,updated_at} : {user_id:userId,data,updated_at})
    }, generation);
    if (!Array.isArray(rows) || rows.length !== 1 || !rows[0]?.updated_at) throw this.conflict();
    return rows[0].updated_at;
  }
  enqueue(task) {
    const next = this.writes.then(task);
    this.writes = next.catch(() => {});
    return next;
  }
  async pull() {
    if (!this.isSignedIn()) return null;
    const generation = this.generation;
    const row = await this.family(generation);
    this.check(generation);
    if (!row) return null;
    const {allowance, ...data} = row.data;
    return {data,updated_at:row.updated_at};
  }
  async push(state) {
    if (!this.isSignedIn()) return;
    const generation = this.generation;
    const {allowance, ...growth} = structuredClone(state);
    return this.enqueue(async () => {
      const row = await this.family(generation);
      await this.store({...row?.data, ...growth}, row?.updated_at, generation);
    });
  }
  schedulePush(state) {
    if (!this.isSignedIn()) return;
    const generation = this.generation;
    clearTimeout(this.pushTimer);
    this.pushTimer = setTimeout(() => {
      if (this.generation !== generation) return;
      this.push(state).catch(error => this.notify(error.message));
    }, 700);
  }
  async pullAllowance() {
    const generation = this.generation;
    const row = await this.family(generation);
    this.check(generation);
    return {book:row?.data.allowance ?? null, version:row?.updated_at ?? null};
  }
  async saveAllowance(book, version) {
    const generation = this.generation;
    this.check(generation);
    if (!book || !Array.isArray(book.expenses) || !Array.isArray(book.rates)) throw new Error("账本内容不完整");
    const snapshot = structuredClone(book);
    return this.enqueue(async () => {
      const row = await this.family(generation);
      if ((row?.updated_at ?? null) !== version) throw this.conflict();
      const next = await this.store({...row?.data, allowance:snapshot}, version, generation);
      this.check(generation);
      return {book:snapshot,version:next};
    });
  }
}
window.starbudCloud = new StarbudCloudSync();
