const STARBUD_DEFAULT_CLOUD = { url: "https://bhejmpgnetzkryezyftp.supabase.co", anonKey: "sb_publishable_c3mQaQrjaVcdEUTWwdsQLA_TylYoAHv" };
class StarbudCloudSync {
  constructor(){this.storageKey="starbud-cloud-config-v1";this.sessionKey="starbud-cloud-session-v1";this.config=this.read(this.storageKey)||STARBUD_DEFAULT_CLOUD;this.session=this.read(this.sessionKey);this.pushTimer=null;}
  read(key){try{return JSON.parse(localStorage.getItem(key));}catch{return null;}}
  isConfigured(){return Boolean(this.config.url&&this.config.anonKey);}
  isSignedIn(){return Boolean(this.session?.access_token&&this.session?.user?.id);}
  userEmail(){return this.session?.user?.email||"";}
  configure(url,anonKey){this.config={url:url.trim().replace(/\/$/,""),anonKey:anonKey.trim()};localStorage.setItem(this.storageKey,JSON.stringify(this.config));}
  headers(auth=false){const headers={apikey:this.config.anonKey,"Content-Type":"application/json"};if(auth&&this.session?.access_token)headers.Authorization=`Bearer ${this.session.access_token}`;return headers;}
  async auth(path,email,password){if(!this.isConfigured())throw new Error("请先填写 Supabase 项目地址和公开密钥");const response=await fetch(`${this.config.url}/auth/v1/${path}`,{method:"POST",headers:this.headers(),body:JSON.stringify({email,password})});const data=await response.json();if(!response.ok)throw new Error(data.msg||data.error_description||data.message||"登录失败");if(data.access_token){this.session=data;localStorage.setItem(this.sessionKey,JSON.stringify(data));}return data;}
  signUp(email,password){return this.auth("signup",email,password);}
  signIn(email,password){return this.auth("token?grant_type=password",email,password);}
  signOut(){this.session=null;localStorage.removeItem(this.sessionKey);}
  async refresh(){const response=await fetch(`${this.config.url}/auth/v1/token?grant_type=refresh_token`,{method:"POST",headers:this.headers(),body:JSON.stringify({refresh_token:this.session.refresh_token})});const data=await response.json();if(!response.ok){this.signOut();throw new Error("登录已过期，请重新登录");}this.session=data;localStorage.setItem(this.sessionKey,JSON.stringify(data));}
  async request(path,options={}){let response=await fetch(`${this.config.url}/rest/v1/${path}`,{...options,headers:{...this.headers(true),...(options.headers||{})}});if(response.status===401&&this.session?.refresh_token){await this.refresh();response=await fetch(`${this.config.url}/rest/v1/${path}`,{...options,headers:{...this.headers(true),...(options.headers||{})}});}if(!response.ok){const data=await response.json().catch(()=>({}));throw new Error(data.message||`云同步失败 (${response.status})`);}return response.status===204?null:response.json();}
  async pull(){if(!this.isSignedIn())return null;const rows=await this.request("family_state?select=data,updated_at&limit=1");return rows?.[0]||null;}
  async push(state){if(!this.isSignedIn())return;await this.request("family_state?on_conflict=user_id",{method:"POST",headers:{Prefer:"resolution=merge-duplicates,return=minimal"},body:JSON.stringify({user_id:this.session.user.id,data:state,updated_at:new Date().toISOString()})});}
  schedulePush(state){if(!this.isSignedIn())return;clearTimeout(this.pushTimer);this.pushTimer=setTimeout(()=>this.push(state).catch(error=>window.dispatchEvent(new CustomEvent("cloud-error",{detail:error.message}))),700);}
}
window.starbudCloud=new StarbudCloudSync();