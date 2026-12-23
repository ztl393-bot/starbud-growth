const STORAGE_KEY = "starbud-growth-v1";

const moduleMeta = {
  english: { label: "英语", icon: "🌍", accent: "#58b6db", description: "单词、短句与跟读" },
  literacy: { label: "识字", icon: "📖", accent: "#f28b82", description: "看图识字与词语" },
  poetry: { label: "古诗", icon: "📜", accent: "#8d79c8", description: "每周一首，亲子共读" },
  math: { label: "算数", icon: "🔢", accent: "#72c69d", description: "10以内加减与数量感" },
  dance: { label: "舞蹈", icon: "💃", accent: "#ed8eb5", description: "动作练习与作品记录" },
  art: { label: "美术", icon: "🎨", accent: "#f3b95f", description: "主题创作与作品收藏" },
  habit: { label: "好习惯", icon: "⭐", accent: "#e4b83b", description: "生活习惯与自理能力" }
};

const seed = {
  profile: { childName: "宝贝", age: 4, petName: "小芽", dailyGoal: 5 },
  rewards: { stars: 0, streak: 0, pet: { full: 40, clean: 60, happy: 50 } },
  weeklyGoals: { english: 3, literacy: 3, poetry: 2, math: 3, dance: 2, art: 2, habit: 5 },
  moments: [],
  habits: [
    { id: "hb1", title: "早晚刷牙", emoji: "🪥", period: "早晚", active: true },
    { id: "hb2", title: "自己收拾玩具", emoji: "🧸", period: "睡前", active: true },
    { id: "hb3", title: "独立穿衣", emoji: "👕", period: "早晨", active: true },
    { id: "hb4", title: "阅读15分钟", emoji: "📚", period: "晚间", active: true },
    { id: "hb5", title: "主动说谢谢", emoji: "💛", period: "全天", active: true }
  ],
  habitLogs: {},
  contents: [
    { id: "e1", module: "english", title: "My Family", detail: "mom, dad, baby；I love my family.", difficulty: "启蒙", emoji: "👨‍👩‍👧", active: true },
    { id: "e2", module: "english", title: "Colors", detail: "red, blue, yellow, green", difficulty: "启蒙", emoji: "🌈", active: true },
    { id: "c1", module: "literacy", title: "大、小、人", detail: "看图识字并组成简单词语", difficulty: "启蒙", emoji: "🀄", active: true },
    { id: "p1", module: "poetry", title: "咏鹅", detail: "唐·骆宾王", difficulty: "简单", emoji: "🦢", active: true, poem: { author: "唐·骆宾王", lines: ["鹅，鹅，鹅，","曲项向天歌。","白毛浮绿水，","红掌拨清波。"] } },
    { id: "p2", module: "poetry", title: "静夜思", detail: "唐·李白", difficulty: "简单", emoji: "🌙", active: true, poem: { author: "唐·李白", lines: ["床前明月光，","疑是地上霜。","举头望明月，","低头思故乡。"] } },
    { id: "m1", module: "math", title: "5以内数量配对", detail: "看图数一数，选出正确数字", difficulty: "启蒙", emoji: "🍎", active: true, questions: [{ prompt:"🍎 🍎 🍎", ask:"一共有几个苹果？", options:["2","3","4"], answer:"3" },{ prompt:"⭐ ⭐ ⭐ ⭐", ask:"一共有几颗星？", options:["3","4","5"], answer:"4" },{ prompt:"🐟 🐟", ask:"一共有几条鱼？", options:["1","2","3"], answer:"2" }] },
    { id: "m2", module: "math", title: "5以内加法", detail: "用实物理解合起来是多少", difficulty: "基础", emoji: "➕", active: true, questions: [{ prompt:"2 + 1", ask:"等于多少？", options:["2","3","4"], answer:"3" },{ prompt:"1 + 3", ask:"等于多少？", options:["3","4","5"], answer:"4" },{ prompt:"2 + 2", ask:"等于多少？", options:["3","4","5"], answer:"4" }] },
    { id: "d1", module: "dance", title: "基本律动", detail: "跟音乐完成10分钟基本律动", difficulty: "启蒙", emoji: "🎵", active: true },
    { id: "a1", module: "art", title: "我的彩色花园", detail: "用三种颜色画一座花园", difficulty: "自由创作", emoji: "🌷", active: true },
    { id: "h1", module: "habit", title: "收拾玩具", detail: "玩具用完后放回原位", difficulty: "每日", emoji: "🧹", active: true }
  ],
  tasks: [
    { id: "t1", contentId: "e1", date: todayKey(), done: false },
    { id: "t2", contentId: "c1", date: todayKey(), done: false },
    { id: "t3", contentId: "m1", date: todayKey(), done: false },
    { id: "t4", contentId: "d1", date: todayKey(), done: false },
    { id: "t5", contentId: "h1", date: todayKey(), done: false }
  ],
  records: []
};

let stateKey = profileKey();
let syncRevision = 0;
let cloudReady = false;
let pendingWrite = null;
let syncError = "";
let state = loadState();
let currentView = "today";
let parentTab = "overview";
let planDate = todayKey();

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}
function normalizeState(saved) {
  if (!saved) return structuredClone(seed);
  return {
    ...structuredClone(seed),
    ...saved,
    profile: { ...seed.profile, ...(saved.profile || {}) },
    rewards: { ...seed.rewards, ...(saved.rewards || {}), pet: { ...seed.rewards.pet, ...(saved.rewards?.pet || {}) } },
    weeklyGoals: { ...seed.weeklyGoals, ...(saved.weeklyGoals || {}) },
    contents: [...seed.contents.map(base => ({...base, ...(saved.contents || []).find(item => item.id === base.id)})), ...(saved.contents || []).filter(item => !seed.contents.some(base => base.id === item.id))],
    moments: saved.moments || [],
    habits: saved.habits || structuredClone(seed.habits),
    habitLogs: saved.habitLogs || {}
  };
}
// 早期版本的资料保留在原来的本机键。每个家庭使用自己的缓存，不将本机资料自动上传。
function profileKey() {
  const cloud = window.starbudCloud;
  if (!cloud?.isSignedIn()) return STORAGE_KEY;
  return STORAGE_KEY + ":family:" + encodeURIComponent(cloud.session.user.id);
}
function loadState() {
  try {
    return normalizeState(JSON.parse(localStorage.getItem(stateKey)));
  } catch { return structuredClone(seed); }
}
function selectProfile() {
  syncRevision++;
  cloudReady = false;
  pendingWrite = null;
  syncError = "";
  stateKey = profileKey();
  state = loadState();
  document.getElementById("modal").close();
  updateHeader();
  setView(currentView === "parent" ? "parent" : "today");
}
function saveState() {
  if (stateKey !== profileKey()) return selectProfile();
  syncRevision++;
  localStorage.setItem(stateKey, JSON.stringify(state));
  if (stateKey !== STORAGE_KEY && cloudReady) {
    const owner = stateKey;
    const done = window.starbudCloud.push(state).then(() => {
      if (stateKey !== owner || pendingWrite !== done) return;
      syncError = "";
      const status = document.getElementById("cloudState");
      if (status) status.textContent = "成长资料已保存到当前家庭。";
    }).catch(err => {
      if (stateKey !== owner || pendingWrite !== done) return;
      syncError = "更改已留在本设备，云同步失败。" + err.message;
      const status = document.getElementById("cloudState");
      if (status) status.textContent = syncError;
      toast(syncError);
    }).finally(() => {
      if (pendingWrite === done) pendingWrite = null;
    });
    pendingWrite = done;
  }
  updateHeader();
}
function getContent(id) { return state.contents.find(x => x.id === id); }
function todayTasks() { return tasksForDate(todayKey()); }
function tasksForDate(date) { return state.tasks.filter(t => t.date === date).map(t => ({ ...t, content: getContent(t.contentId) })).filter(t => t.content); }
function dateKey(value) { const d = new Date(value); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; }
function weekStart() { const d = new Date(); const day = d.getDay() || 7; d.setHours(0,0,0,0); d.setDate(d.getDate()-day+1); return d; }
function weekDates() { const start = weekStart(); return Array.from({length:7},(_,i)=>{const d=new Date(start);d.setDate(start.getDate()+i);return d;}); }
function weekRecords() { const start = weekStart(); return state.records.filter(r => new Date(r.date) >= start); }
function moduleProgress(key) { return weekRecords().filter(r => getContent(r.contentId)?.module === key).length; }
function escapeHtml(v="") { return String(v).replace(/[&<>'"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;",'"':"&quot;"}[c])); }
function toast(message) {
  const el = document.getElementById("toast"); el.textContent = message; el.classList.add("show");
  clearTimeout(toast.timer); toast.timer = setTimeout(() => el.classList.remove("show"), 1900);
}

function buildNav() {
  const nav = document.getElementById("mainNav");
  nav.innerHTML = `<button class="nav-item" data-view="today"><span>🏠</span><b>今天</b></button>
    <a class="nav-item" href="wallet.html" aria-label="我的零用钱" title="我的零用钱"><span><img src="assets/ice-crown.svg" width="26" height="26" alt=""></span><b>零用钱</b></a>
    <button class="nav-item" data-view="modules"><span>🧩</span><b>学习乐园</b></button>
    <button class="nav-item" data-view="growth"><span>🌳</span><b>成长档案</b></button>
    <button class="nav-item" data-view="habits"><span>✅</span><b>习惯养成</b></button>
    <button class="nav-item" data-view="pet"><span>🐰</span><b>我的小芽</b></button>`;
}
function updateHeader() {
  const d = new Date();
  document.getElementById("dateLabel").textContent = `${d.getFullYear()}年${d.getMonth()+1}月${d.getDate()}日 · ${["星期日","星期一","星期二","星期三","星期四","星期五","星期六"][d.getDay()]}`;
  document.getElementById("starValue").textContent = state.rewards.stars;
  document.getElementById("streakValue").textContent = state.rewards.streak;
  document.getElementById("brandChildName").textContent = `${state.profile.childName}的成长空间`;
}
function setView(view) {
  currentView = view;
  document.querySelectorAll(".nav-item").forEach(x => x.classList.toggle("active", x.dataset.view === view));
  document.querySelector(".sidebar").classList.remove("open");
  const titles = { today: "今天", modules: "学习乐园", growth: "成长档案", habits: "习惯养成", pet: `我的${state.profile.petName}`, parent: "家长中心", lesson: "一起学习" };
  document.getElementById("pageTitle").textContent = titles[view] || "星芽成长台";
  if (view === "today") renderToday();
  else if (view === "modules") renderModules();
  else if (view === "growth") renderGrowth();
  else if (view === "habits") renderHabits();
  else if (view === "pet") renderPet();
  else if (view === "parent") renderParent();
}

function renderToday() {
  const tasks = todayTasks(); const done = tasks.filter(t => t.done).length; const pct = tasks.length ? Math.round(done/tasks.length*100) : 0;
  document.getElementById("appContent").innerHTML = `<div class="welcome"><div><h2>${timeGreeting()}，${escapeHtml(state.profile.childName)}！</h2><p>${tasks.length ? `今天有 ${tasks.length} 个小任务，完成一个就能得到一颗星。` : "今天还没有任务，请让家长来安排吧。"}</p></div><div class="progress-ring" style="--progress:${pct}%"><b>${done}/${tasks.length}</b></div></div>
    <div class="section-head"><div><h2>📋 今日任务</h2><p>一次专心完成一件小事</p></div></div>
    ${tasks.length ? `<div class="grid task-grid">${tasks.map(taskCard).join("")}</div>` : `<div class="empty">暂时没有任务</div>`}
    <div class="today-tools"><button data-view="growth"><span>🌳</span><b>查看本周成长</b><small>已完成 ${weekRecords().length} 项</small></button><button data-action="add-moment"><span>✍️</span><b>记录一个瞬间</b><small>作品、舞蹈或新发现</small></button></div>
    <div class="section-head"><div><h2>✨ 继续探索</h2><p>从喜欢的内容开始</p></div><button class="secondary" data-action="all-modules">全部课程</button></div>
    <div class="grid module-grid">${Object.entries(moduleMeta).slice(0,3).map(([k,v]) => moduleCard(k,v)).join("")}</div>`;
}
function timeGreeting() { const h = new Date().getHours(); return h < 11 ? "早上好" : h < 14 ? "中午好" : h < 18 ? "下午好" : "晚上好"; }
function taskCard(t) {
  const m = moduleMeta[t.content.module];
  return `<article class="task-card ${t.done ? "done" : ""}" style="--tint:${m.accent}18"><div class="task-icon">${escapeHtml(t.content.emoji || m.icon)}</div><div><span class="pill">${m.label}</span><h3>${escapeHtml(t.content.title)}</h3><p>${escapeHtml(t.content.detail)}</p></div><button class="complete-btn" data-task="${t.id}" aria-label="${t.done ? "取消完成" : "完成任务"}">✓</button></article>`;
}
function moduleCard(key, m) {
  const count = state.contents.filter(x => x.module === key && x.active).length;
  return `<article class="module-card" style="--accent:${m.accent};--tint:${m.accent}18"><div class="module-icon">${m.icon}</div><h3>${m.label}</h3><p>${m.description} · ${count}项内容</p><button data-module="${key}">开始探索 →</button></article>`;
}
function renderModules() {
  document.getElementById("appContent").innerHTML = `<div class="welcome"><div><h2>选择今天想探索的内容</h2><p>兴趣是最好的开始，学一会儿也很棒。</p></div></div><div class="grid module-grid">${Object.entries(moduleMeta).map(([k,v]) => moduleCard(k,v)).join("")}</div>`;
}
function renderModuleLesson(module) {
  const items = state.contents.filter(x => x.module === module && x.active);
  const meta = moduleMeta[module];
  document.getElementById("pageTitle").textContent = meta.label;
  if (!items.length) { document.getElementById("appContent").innerHTML = '<div class="empty">这个课程还没有内容，请让家长添加。</div>'; return; }
  document.getElementById("appContent").innerHTML = '<div class="section-head"><div><h2>'+meta.icon+' '+meta.label+'课程</h2><p>'+meta.description+'</p></div><button class="secondary" data-action="back-modules">返回</button></div><div class="lesson-library">'+items.map(item=>'<article class="lesson-entry"><div class="lesson-entry-icon">'+escapeHtml(item.emoji||meta.icon)+'</div><div><span class="pill">'+escapeHtml(item.difficulty)+'</span><h3>'+escapeHtml(item.title)+'</h3><p>'+escapeHtml(item.detail)+'</p></div><button class="primary" data-lesson="'+item.id+'">开始</button></article>').join('')+'</div>';
}
function openLesson(id) {
  const item=getContent(id); if(!item) return;
  const meta=moduleMeta[item.module];
  document.getElementById("pageTitle").textContent=item.title;
  if(item.module==="math" && item.questions?.length) return renderMathQuestion(id,0);
  if(item.module==="poetry" && item.poem) {
    const poemText=[item.title,item.poem.author,...item.poem.lines].join("，");
    document.getElementById("appContent").innerHTML='<div class="practice"><div class="section-head"><div><h2>'+meta.icon+' 古诗共读</h2><p>先听一遍，再跟读，最后试着背一背</p></div><button class="secondary" data-module="'+item.module+'">返回课程</button></div><article class="lesson-card poem-card"><div class="lesson-emoji">'+escapeHtml(item.emoji||meta.icon)+'</div><h2>'+escapeHtml(item.title)+'</h2><small>'+escapeHtml(item.poem.author)+'</small><div class="poem-lines">'+item.poem.lines.map(line=>'<p>'+escapeHtml(line)+'</p>').join('')+'</div><div class="answer-options"><button class="option" data-speak="'+escapeHtml(poemText)+'">🔊 听古诗</button><button class="option primary-option" data-finish-lesson="'+item.id+'">我会朗读了</button></div></article></div>';
    return;
  }
  const speak = item.module==="english" ? '<button class="option" data-speak="'+escapeHtml(item.title+'. '+item.detail)+'">🔊 听一听</button>' : '<button class="option" data-action="practice-try">跟着家长试一试</button>';
  document.getElementById("appContent").innerHTML='<div class="practice"><div class="section-head"><div><h2>'+meta.icon+' '+meta.label+'</h2><p>'+escapeHtml(item.difficulty)+'</p></div><button class="secondary" data-module="'+item.module+'">返回课程</button></div><article class="lesson-card"><div class="lesson-emoji">'+escapeHtml(item.emoji||meta.icon)+'</div><h2>'+escapeHtml(item.title)+'</h2><p>'+escapeHtml(item.detail)+'</p><div class="answer-options">'+speak+'<button class="option primary-option" data-finish-lesson="'+item.id+'">我完成了</button></div></article></div>';
}
function renderMathQuestion(id,index,selected="") {
  const item=getContent(id), q=item?.questions?.[index]; if(!q) return finishPractice(id);
  const answered=Boolean(selected), correct=selected===q.answer;
  document.getElementById("appContent").innerHTML='<div class="practice"><div class="section-head"><div><h2>🔢 '+escapeHtml(item.title)+'</h2><p>第 '+(index+1)+' / '+item.questions.length+' 题</p></div><button class="secondary" data-module="math">退出练习</button></div><article class="lesson-card math-card"><div class="math-prompt">'+escapeHtml(q.prompt)+'</div><h2>'+escapeHtml(q.ask)+'</h2><div class="math-options">'+q.options.map(option=>'<button class="math-option '+(answered&&option===q.answer?'correct ':'')+(answered&&option===selected&&option!==q.answer?'wrong':'')+'" data-math-id="'+id+'" data-question="'+index+'" data-answer="'+option+'" '+(answered?'disabled':'')+'>'+escapeHtml(option)+'</button>').join('')+'</div>'+(answered?'<div class="answer-feedback '+(correct?'good':'retry')+'">'+(correct?'答对啦！':'再数一数，正确答案是 '+q.answer)+'</div><button class="primary next-question" data-next-question="'+id+'" data-next-index="'+(index+1)+'">'+(index+1<item.questions.length?'下一题':'完成练习')+'</button>':'')+'</article></div>';
}
function finishPractice(id) {
  const item=getContent(id); if(!item) return;
  const already=state.records.some(r=>r.contentId===id && dateKey(r.date)===todayKey() && r.result==="练习完成");
  if(!already){state.records.push({id:crypto.randomUUID(),taskId:null,contentId:id,date:new Date().toISOString(),result:"练习完成"});state.rewards.stars++;}
  saveState(); toast(already?"今天已经完成过这项练习":"练习完成，得到 1 颗星 ⭐"); renderModuleLesson(item.module);
}
function speakLesson(text) {
  if(!("speechSynthesis" in window)) return toast("当前浏览器暂不支持朗读");
  speechSynthesis.cancel(); const utterance=new SpeechSynthesisUtterance(text);
  utterance.lang=/[A-Za-z]/.test(text) && !/[一-龥]/.test(text)?"en-US":"zh-CN"; utterance.rate=.82; speechSynthesis.speak(utterance);
}
function toggleTask(id) {
  const t = state.tasks.find(x => x.id === id); if (!t) return;
  t.done = !t.done;
  if (t.done) { state.rewards.stars += 1; state.records.push({ id: crypto.randomUUID(), taskId: t.id, contentId: t.contentId, date: new Date().toISOString(), result: "完成" }); toast("完成啦，得到 1 颗星 ⭐"); }
  else { state.rewards.stars = Math.max(0, state.rewards.stars - 1); const idx = state.records.map(x=>x.taskId).lastIndexOf(t.id); if (idx >= 0) state.records.splice(idx,1); }
  const all = todayTasks(); state.rewards.streak = all.length && all.every(x=>x.done) ? Math.max(1,state.rewards.streak) : state.rewards.streak;
  saveState(); renderToday();
}

function habitDoneIds(date=todayKey()) { return new Set(state.habitLogs[date] || []); }
function habitStreak() {
  const active=state.habits.filter(h=>h.active); if(!active.length) return 0;
  let streak=0, cursor=new Date();
  if(active.some(h=>!habitDoneIds(dateKey(cursor)).has(h.id))) cursor.setDate(cursor.getDate()-1);
  for(let i=0;i<60;i++){const done=habitDoneIds(dateKey(cursor));if(active.every(h=>done.has(h.id))){streak++;cursor.setDate(cursor.getDate()-1);}else break;}
  return streak;
}
function renderHabits() {
  const active=state.habits.filter(h=>h.active), done=habitDoneIds(), completed=active.filter(h=>done.has(h.id)).length;
  const pct=active.length?Math.round(completed/active.length*100):0;
  const recent=Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-6+i);return d;});
  document.getElementById("appContent").innerHTML='<div class="welcome"><div><h2>今天的好习惯</h2><p>每天做好一点点，慢慢变成自己的能力。</p></div><button class="secondary" data-action="add-habit">＋ 新习惯</button></div>'+
    '<section class="habit-overview"><div class="progress-ring" style="--progress:'+pct+'%"><b>'+completed+'/'+active.length+'</b></div><div><small>今日进度</small><h2>'+(completed===active.length&&active.length?'全部完成，真棒！':'还有 '+(active.length-completed)+' 个小习惯')+'</h2><p>连续全部完成 <b>'+habitStreak()+'</b> 天</p></div></section>'+
    '<div class="habit-list">'+active.map(h=>'<button class="habit-card '+(done.has(h.id)?'done':'')+'" data-habit="'+h.id+'"><span class="habit-check">'+(done.has(h.id)?'✓':'')+'</span><span class="habit-emoji">'+escapeHtml(h.emoji)+'</span><span><b>'+escapeHtml(h.title)+'</b><small>'+escapeHtml(h.period)+'</small></span><em>'+(done.has(h.id)?'已完成':'+1 ⭐')+'</em></button>').join('')+'</div>'+
    '<div class="section-head"><div><h2>最近7天</h2><p>全部完成的一天会点亮一片叶子</p></div></div><div class="habit-week">'+recent.map(d=>{const key=dateKey(d),ids=habitDoneIds(key),all=active.length&&active.every(h=>ids.has(h.id));return '<div class="'+(all?'complete':'')+'"><span>🍃</span><b>'+['日','一','二','三','四','五','六'][d.getDay()]+'</b><small>'+ids.size+'/'+active.length+'</small></div>'}).join('')+'</div>';
}
function toggleHabit(id) {
  const date=todayKey(), ids=habitDoneIds(date), wasDone=ids.has(id);
  if(wasDone){ids.delete(id);state.rewards.stars=Math.max(0,state.rewards.stars-1);}else{ids.add(id);state.rewards.stars++;}
  state.habitLogs[date]=Array.from(ids); saveState(); renderHabits(); toast(wasDone?"已取消打卡":"好习惯打卡成功，得到 1 颗星 ⭐");
}
function openHabitModal() {
  const modal=document.getElementById("modal");
  document.getElementById("modalTitle").textContent="添加家庭习惯";
  document.getElementById("modalBody").innerHTML='<div class="form-grid"><label>图标<input name="emoji" value="🌟" maxlength="4"></label><label>时间<select name="period"><option>早晨</option><option>全天</option><option>晚间</option><option>睡前</option><option>早晚</option></select></label><label class="span-2">习惯名称<input name="title" required maxlength="30" placeholder="例如：饭前自己洗手"></label></div>';
  document.getElementById("modalActions").innerHTML='<button class="secondary" value="cancel">取消</button><button class="primary" value="default" data-save-habit>保存习惯</button>'; modal.showModal();
}
function saveHabit() {
  const form=document.getElementById("modalForm");if(!form.reportValidity())return;
  const data=Object.fromEntries(new FormData(form).entries());state.habits.push({id:crypto.randomUUID(),...data,active:true});
  saveState();document.getElementById("modal").close();renderHabits();toast("新习惯已添加");
}
function renderGrowth() {
  const dates = weekDates();
  const weeklyDone = weekRecords().length;
  const goalTotal = Object.values(state.weeklyGoals).reduce((a,b)=>a+Number(b||0),0);
  const goalCards = Object.entries(moduleMeta).map(([key,m]) => {
    const done=moduleProgress(key), goal=Number(state.weeklyGoals[key]||0);
    const pct=goal?Math.min(100,Math.round(done/goal*100)):0;
    return '<article class="goal-item"><div class="goal-icon" style="--tint:'+m.accent+'20">'+m.icon+'</div><div><b>'+m.label+'</b><small>'+done+'/'+goal+' 次</small><div class="mini-progress"><span style="width:'+pct+'%;background:'+m.accent+'"></span></div></div></article>';
  }).join('');
  const days = dates.map((d,i) => {
    const key=dateKey(d), count=tasksForDate(key).filter(t=>t.done).length;
    return '<div class="day-dot '+(count?'active ':'')+(key===todayKey()?'today':'')+'"><b>'+['一','二','三','四','五','六','日'][i]+'</b><span>'+(count||'·')+'</span></div>';
  }).join('');
  const badges = [
    ['🌱','第一次出发',state.records.length>=1,'完成第一个任务'],
    ['🔥','坚持小达人',state.rewards.streak>=3,'连续完成3天'],
    ['⭐','星星收藏家',state.records.length>=10,'累计完成10项'],
    ['🎨','小小创作者',state.moments.length>=3,'收藏3个成长瞬间']
  ].map(a=>'<article class="achievement '+(a[2]?'unlocked':'')+'"><span>'+a[0]+'</span><b>'+a[1]+'</b><small>'+(a[2]?'已获得':a[3])+'</small></article>').join('');
  document.getElementById("appContent").innerHTML = '<div class="welcome"><div><h2>'+escapeHtml(state.profile.childName)+'的成长档案</h2><p>看见每一点积累，也收藏值得记住的瞬间。</p></div><button class="primary" data-action="add-moment">＋ 记一笔</button></div>'+
    '<section class="growth-summary"><div><small>本周完成</small><strong>'+weeklyDone+'</strong><span>项</span></div><div class="week-strip">'+days+'</div><div><small>周目标</small><strong>'+Math.min(weeklyDone,goalTotal)+'</strong><span>/'+goalTotal+'</span></div></section>'+
    '<div class="section-head"><div><h2>本周能力进度</h2><p>按课程目标查看练习频次</p></div></div><div class="goal-grid">'+goalCards+'</div>'+
    '<div class="section-head"><div><h2>成长勋章</h2><p>鼓励过程，不比较速度</p></div></div><div class="badge-row">'+badges+'</div>'+
    '<div class="section-head"><div><h2>成长瞬间</h2><p>记录作品、舞蹈和生活中的新发现</p></div><button class="secondary" data-action="add-moment">添加记录</button></div>'+momentsList();
}
function momentsList() {
  if (!state.moments.length) return '<div class="empty">还没有成长记录，今天就写下第一条吧。</div>';
  return '<div class="timeline">'+state.moments.slice().reverse().map(m=>'<article class="moment"><div class="moment-icon">'+escapeHtml(m.emoji||'✨')+'</div><div><small>'+new Date(m.date).toLocaleDateString('zh-CN')+'</small><h3>'+escapeHtml(m.title)+'</h3><p>'+escapeHtml(m.note)+'</p></div><button class="icon-btn" data-delete-moment="'+m.id+'" title="删除记录">×</button></article>').join('')+'</div>';
}
function openMomentModal() {
  const modal = document.getElementById("modal");
  document.getElementById("modalTitle").textContent = "记录成长瞬间";
  document.getElementById("modalBody").innerHTML = '<div class="form-grid"><label>类型<select name="emoji"><option value="🎨">美术作品</option><option value="💃">舞蹈练习</option><option value="📚">学习突破</option><option value="🌿">生活成长</option><option value="💛">亲子时光</option></select></label><label>日期<input name="date" type="date" value="'+todayKey()+'" required></label><label class="span-2">标题<input name="title" required maxlength="40" placeholder="例如：第一次完整跳完小舞蹈"></label><label class="span-2">想记下的话<textarea name="note" required maxlength="300" placeholder="她做了什么、哪里进步了、当时说了什么……"></textarea></label></div>';
  document.getElementById("modalActions").innerHTML = '<button class="secondary" value="cancel">取消</button><button class="primary" value="default" data-save-moment>保存记录</button>';
  modal.showModal();
}
function saveMoment() {
  const form=document.getElementById("modalForm"); if(!form.reportValidity()) return;
  const data=Object.fromEntries(new FormData(form).entries());
  state.moments.push({id:crypto.randomUUID(),...data,date:new Date(data.date+'T12:00:00').toISOString()});
  saveState(); document.getElementById("modal").close(); renderGrowth(); toast("成长瞬间已收藏");
}
function deleteMoment(id) {
  if (!confirm("删除这条成长记录吗？")) return;
  state.moments=state.moments.filter(m=>m.id!==id); saveState(); renderGrowth();
}
function renderPet() {
  const p = state.rewards.pet;
  document.getElementById("appContent").innerHTML = `<div class="welcome"><div><h2>🐰 ${escapeHtml(state.profile.petName)}</h2><p>完成学习获得星星，用星星照顾好朋友。</p></div></div><section class="pet-panel"><div class="pet-figure">🐰</div><div><h2>${escapeHtml(state.profile.petName)}今天怎么样？</h2>${meter("🥕 饱饱",p.full,"#f28b82")}${meter("🛁 干净",p.clean,"#58b6db")}${meter("😊 开心",p.happy,"#ffd66b")}<div class="pet-actions"><button data-pet="full">🥕 喂食 · 1⭐</button><button data-pet="clean">🛁 洗澡 · 1⭐</button><button data-pet="happy">🤗 玩耍 · 1⭐</button></div></div></section>`;
}
function meter(label,value,color) { return `<div class="meter"><b>${label}</b><div class="meter-track"><div class="meter-fill" style="--value:${value}%;--meter:${color}"></div></div><span>${value}</span></div>`; }
function carePet(type) {
  if (state.rewards.stars < 1) return toast("先完成一个学习任务，赚到星星吧");
  state.rewards.stars--; state.rewards.pet[type] = Math.min(100, state.rewards.pet[type]+20); saveState(); renderPet(); toast("小芽更开心啦！");
}

function renderParent() {
  const labels = { overview:"概览", content:"内容库", schedule:"学习计划", goals:"周目标", records:"学习记录", settings:"设置" };
  document.getElementById("appContent").innerHTML = `<div class="panel"><div class="parent-tabs">${Object.entries(labels).map(([k,v])=>`<button class="parent-tab ${parentTab===k?"active":""}" data-parent-tab="${k}">${v}</button>`).join("")}</div><div id="parentPane">${parentPane()}</div></div>`;
}
function cloudPanel(mode = "signin") {
  const cloud = window.starbudCloud;
  if (cloud?.isSignedIn()) {
    return `<section class="family-panel" id="cloudPanel">
      <h3>家庭账号 · ${escapeHtml(cloud.userEmail())}</h3>
      <p id="cloudState" role="status">${escapeHtml(syncError || (cloudReady ? "当前家庭的成长记录和零用钱可在其他设备登录后查看。" : "正在读取家庭资料…"))}</p>
      <div class="settings-actions">
        <button class="primary" data-action="sync-now">立即同步</button>
        <button class="secondary" data-action="cloud-signout">退出登录</button>
      </div></section>`;
  }
  const legacy = mode === "legacy";
  const signup = mode === "signup";
  const recover = mode === "recover";
  const createPassword = signup || recover;
  const title = signup ? "注册家庭账号" : recover ? "重设家庭密码" : legacy ? "原邮箱登录" : "家庭登录";
  const tip = signup ? "无需邮箱。注册后请保存一次性显示的家庭恢复码。" :
    recover ? "请输入注册时的用户名和最近一次保存的恢复码。" :
    legacy ? "适用于之前用邮箱注册的家庭账号。" : "与零用钱账本共用账号。本机资料单独保留。";
  return `<section class="family-panel" id="cloudPanel">
    <h3>${title}</h3><p>${tip}</p>
    <form id="cloudForm" method="post" data-mode="${mode}">
      <label>${legacy ? "家庭邮箱" : "用户名"}
        <input id="cloudUser" type="${legacy ? "email" : "text"}" autocomplete="username" autocapitalize="none" spellcheck="false"
          required placeholder="${legacy ? "原注册邮箱" : signup ? "3–24 位汉字、字母、数字、_ 或 -" : "请输入家庭用户名"}"></label>
      ${recover ? `<label>家庭恢复码<input id="cloudRecoveryInput" type="password" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="粘贴保存的恢复码" required></label>` : ""}
      <label>${recover ? "新密码" : "密码"}
        <input id="cloudPassword" type="password" autocomplete="${createPassword ? "new-password" : "current-password"}" required
          minlength="${legacy ? 6 : 5}" placeholder="${legacy ? "请输入原邮箱密码" : createPassword ? "请设置 5 至 128 个字符" : "请输入密码（5 至 128 个字符）"}"></label>
      ${legacy ? `<details class="legacy-setup"><summary>原云端设置</summary>
        <label>Supabase 项目地址<input id="cloudUrl" type="url" value="${escapeHtml(cloud?.config?.url || "")}"></label>
        <label>公开密钥（anon key）<textarea id="cloudKey">${escapeHtml(cloud?.config?.anonKey || "")}</textarea></label>
      </details>` : ""}
      <div class="family-options"><label><input id="cloudRemember" type="checkbox" checked>记住登录状态</label>
        ${mode === "signin" ? `<button type="button" class="text-link" id="cloudReset" data-cloud-mode="recover">忘记密码</button>` : ""}
      </div>
      <div role="alert" id="cloudError"></div>
      <button class="primary" type="submit" id="cloudSubmit">${signup ? "创建家庭账号" : recover ? "重设密码并登录" : "登录并同步"}</button>
      <div class="family-options">
        ${mode === "signin" ? `<button type="button" class="text-link" id="cloudRegister" data-cloud-mode="signup">首次注册</button>
          <button type="button" class="text-link" id="cloudLegacy" data-cloud-mode="legacy">原邮箱登录</button>` :
          `<button type="button" class="text-link" data-cloud-mode="signin">返回用户名登录</button>`}
      </div>
    </form></section>`;
}
function parentPane() {
  if (parentTab === "overview") {
    const doneToday = todayTasks().filter(x=>x.done).length;
    return `<div class="grid stats"><div class="stat-card"><small>今日完成</small><strong>${doneToday}/${todayTasks().length}</strong></div><div class="stat-card"><small>累计学习</small><strong>${state.records.length}</strong></div><div class="stat-card"><small>内容数量</small><strong>${state.contents.length}</strong></div><div class="stat-card"><small>可用星星</small><strong>${state.rewards.stars}</strong></div></div><div class="section-head"><div><h3>最近完成</h3><p>自动记录孩子完成的内容</p></div></div>${recordsTable(state.records.slice(-5).reverse())}`;
  }
  if (parentTab === "content") return `<div class="section-head"><div><h3>课程内容库</h3><p>${stateKey === STORAGE_KEY ? "内容保存在当前浏览器" : "内容保存在当前家庭账号"}，可随时维护</p></div><button class="primary" data-action="add-content">＋ 添加内容</button></div>${contentTable()}`;
  if (parentTab === "schedule") {
    const plannedIds = new Set(tasksForDate(planDate).map(x=>x.contentId));
    return '<div class="section-head plan-head"><div><h3>安排学习任务</h3><p>可提前安排本周任意一天，建议每天 3–6 项</p></div><label>计划日期<input id="planDate" type="date" value="'+planDate+'"></label></div><div class="table-wrap"><table><thead><tr><th>加入</th><th>课程</th><th>内容</th><th>难度</th></tr></thead><tbody>'+state.contents.filter(x=>x.active).map(x=>'<tr><td><input type="checkbox" data-schedule="'+x.id+'" '+(plannedIds.has(x.id)?'checked':'')+'></td><td>'+moduleMeta[x.module].icon+' '+moduleMeta[x.module].label+'</td><td><b>'+escapeHtml(x.title)+'</b><br><small>'+escapeHtml(x.detail)+'</small></td><td>'+escapeHtml(x.difficulty)+'</td></tr>').join('')+'</tbody></table></div>';
  }
  if (parentTab === "goals") return '<div class="section-head"><div><h3>每周成长目标</h3><p>目标是节奏提醒，不用于比较和排名</p></div></div><div class="goal-settings">'+Object.entries(moduleMeta).map(([key,m])=>'<label><span>'+m.icon+' '+m.label+'</span><input type="number" min="0" max="14" value="'+Number(state.weeklyGoals[key]||0)+'" data-goal="'+key+'"><small>本周已完成 '+moduleProgress(key)+' 次</small></label>').join('')+'</div><div class="settings-actions"><button class="primary" data-action="save-goals">保存周目标</button></div>';
  if (parentTab === "records") return `<div class="section-head"><div><h3>学习记录</h3><p>这里记录每一次任务完成情况</p></div></div>${recordsTable(state.records.slice().reverse())}`;
  return `${cloudPanel()}<div class="section-head"><div><h3>基础设置</h3><p>${stateKey === STORAGE_KEY ? "当前修改保存在本机" : "修改将保存到当前家庭账号"}</p></div></div><div class="form-grid"><label>孩子称呼<input id="settingName" value="${escapeHtml(state.profile.childName)}"></label><label>年龄<input id="settingAge" type="number" min="2" max="12" value="${Number(state.profile.age)}"></label><label>宠物名字<input id="settingPet" value="${escapeHtml(state.profile.petName)}"></label><label>每日建议任务数<input id="settingGoal" type="number" min="1" max="10" value="${Number(state.profile.dailyGoal)}"></label></div><div class="settings-actions"><button class="primary" data-action="save-settings">保存设置</button><button class="danger" data-action="reset-data">恢复示例数据</button></div>`;
}
function contentTable() {
  return `<div class="table-wrap"><table><thead><tr><th>课程</th><th>内容</th><th>难度</th><th>状态</th><th>操作</th></tr></thead><tbody>${state.contents.map(x=>`<tr><td>${moduleMeta[x.module].icon} ${moduleMeta[x.module].label}</td><td><b>${escapeHtml(x.title)}</b><br><small>${escapeHtml(x.detail)}</small></td><td>${escapeHtml(x.difficulty)}</td><td><span class="pill">${x.active?"启用":"停用"}</span></td><td><div class="row-actions"><button class="icon-btn" data-edit-content="${x.id}" title="编辑">✎</button><button class="icon-btn" data-toggle-content="${x.id}" title="切换状态">${x.active?"⏸":"▶"}</button></div></td></tr>`).join("")}</tbody></table></div>`;
}
function recordsTable(records) {
  if (!records.length) return `<div class="empty">还没有完成记录</div>`;
  return `<div class="table-wrap"><table><thead><tr><th>时间</th><th>课程</th><th>内容</th><th>结果</th></tr></thead><tbody>${records.map(r=>{const c=getContent(r.contentId);return c?`<tr><td>${new Date(r.date).toLocaleString("zh-CN",{month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"})}</td><td>${moduleMeta[c.module].label}</td><td>${escapeHtml(c.title)}</td><td><span class="pill">${r.result}</span></td></tr>`:""}).join("")}</tbody></table></div>`;
}
function setParentTab(tab) { parentTab = tab; renderParent(); }
function scheduleContent(id, checked) {
  const idx = state.tasks.findIndex(x=>x.contentId===id && x.date===planDate);
  if (checked && idx<0) state.tasks.push({id:crypto.randomUUID(),contentId:id,date:planDate,done:false});
  if (!checked && idx>=0) state.tasks.splice(idx,1);
  saveState(); toast(checked ? "已加入今日任务" : "已移出今日任务");
}
function openContentModal(existing) {
  const modal = document.getElementById("modal");
  document.getElementById("modalTitle").textContent = existing ? "编辑学习内容" : "添加学习内容";
  document.getElementById("modalBody").innerHTML = `<div class="form-grid"><label>课程<select name="module">${Object.entries(moduleMeta).map(([k,v])=>`<option value="${k}" ${existing?.module===k?"selected":""}>${v.label}</option>`).join("")}</select></label><label>图标或表情<input name="emoji" value="${escapeHtml(existing?.emoji||"")}" placeholder="例如：🍎"></label><label class="span-2">内容名称<input name="title" required value="${escapeHtml(existing?.title||"")}" placeholder="例如：认识红、黄、蓝"></label><label class="span-2">学习说明<textarea name="detail" required placeholder="学习目标、单词、动作或活动说明">${escapeHtml(existing?.detail||"")}</textarea></label><label>难度<input name="difficulty" value="${escapeHtml(existing?.difficulty||"启蒙")}"></label></div>`;
  document.getElementById("modalActions").innerHTML = `<button class="secondary" value="cancel">取消</button><button class="primary" value="default" data-save-content="${existing?.id||""}">保存</button>`;
  modal.showModal();
}
function saveContent(id) {
  const form = document.getElementById("modalForm"); if (!form.reportValidity()) return;
  const fd = new FormData(form); const data = Object.fromEntries(fd.entries());
  if (id) Object.assign(state.contents.find(x=>x.id===id),data);
  else state.contents.push({id:crypto.randomUUID(),...data,active:true});
  saveState(); document.getElementById("modal").close(); renderParent(); toast("内容已保存");
}
let authBusy = false;
const codeDialog = document.getElementById("cloudRecoveryDialog");
const recoveryText = document.getElementById("cloudRecoveryCode");
const copyHint = document.getElementById("cloudCopyStatus");

function clearRecovery() {
  recoveryText.textContent = "";
  codeDialog.close();
}

codeDialog.addEventListener("cancel", event => event.preventDefault());
document.getElementById("cloudRecoveryCopy").onclick = async () => {
  try {
    await navigator.clipboard.writeText(recoveryText.textContent);
    copyHint.textContent = "已复制。请保存在只有家长能看到的地方。";
  } catch {
    copyHint.textContent = "请长按恢复码，手动选择并复制。";
  }
};
document.getElementById("cloudRecoverySaved").onclick = () => {
  clearRecovery();
  syncNow();
};

document.addEventListener("submit", event => {
  if (event.target.id !== "cloudForm") return;
  event.preventDefault();
  cloudAuth(event.target);
});

function checkCloudPassword(field) {
  const legacy = field.form.dataset.mode === "legacy";
  const length = legacy ? field.value.length : [...field.value].length;
  if (length >= field.minLength && (legacy || length <= 128)) return true;
  field.form.querySelector("#cloudError").textContent = legacy ? "原邮箱密码至少需要 6 个字符。" :
    length < 5 ? "密码至少需要 5 个字符，请再输入 " + (5 - length) + " 个。" : "密码不能超过 128 个字符。";
  field.focus();
  return false;
}
document.addEventListener("invalid", event => {
  if (event.target.id === "cloudPassword" && event.target.validity.tooShort) {
    event.preventDefault();
    checkCloudPassword(event.target);
  }
}, true);

async function cloudAuth(form) {
  if (authBusy) return;
  const cloud = window.starbudCloud;
  const mode = form.dataset.mode;
  const legacy = mode === "legacy";
  const user = form.querySelector("#cloudUser").value.trim();
  const secret = form.querySelector("#cloudPassword");
  const recovery = form.querySelector("#cloudRecoveryInput");
  const remember = form.querySelector("#cloudRemember").checked;
  const submit = form.querySelector("#cloudSubmit");
  const label = submit.textContent;
  const error = form.querySelector("#cloudError");
  error.textContent = "";
  if (!legacy && !/^[\p{Script=Han}a-zA-Z0-9_-]{3,24}$/u.test(user)) {
    error.textContent = "用户名请用 3–24 位汉字、字母、数字、下划线或短横线。";
    return;
  }
  if (!checkCloudPassword(secret)) return;
  if (legacy && form.querySelector(".legacy-setup").open) {
    const url = form.querySelector("#cloudUrl").value.trim();
    const key = form.querySelector("#cloudKey").value.trim();
    if (!/^https:\/\/[^/?#@\s]+\/?$/.test(url) || !key) {
      error.textContent = "请输入原项目的 HTTPS 地址和公开密钥。";
      return;
    }
    cloud.configure(url, key);
  }
  authBusy = true;
  for (const button of form.querySelectorAll("button")) button.disabled = true;
  submit.textContent = "正在连接…";
  try {
    const request = mode === "signup" ? cloud.signUp(user, secret.value, remember)
      : mode === "recover" ? cloud.recover(user, recovery.value.trim(), secret.value, remember)
      : cloud.signIn(user, secret.value, remember);
    secret.value = "";
    if (recovery) recovery.value = "";
    const result = await request;
    if (!result?.access_token || !cloud.isSignedIn()) throw new Error("登录尚未完成，请重试。");
    selectProfile();
    if (result.recovery_code) {
      recoveryText.textContent = result.recovery_code;
      copyHint.textContent = "恢复码只显示这一次，重设密码后旧码失效。";
      codeDialog.showModal();
    } else {
      await syncNow();
    }
  } catch (err) {
    const message = /invalid login/i.test(err.message) ? "邮箱或密码不正确，请重新输入。" : err.message;
    if (error.isConnected) {
      error.textContent = message;
      if (!legacy) cloud.offerDirect(error,err);
    }
    else toast(message);
  } finally {
    authBusy = false;
    submit.textContent = label;
    for (const button of form.querySelectorAll("button")) button.disabled = false;
  }
}

async function syncNow() {
  const cloud = window.starbudCloud;
  if (!cloud?.isSignedIn() || stateKey !== profileKey()) return selectProfile();
  const revision = ++syncRevision;
  const status = document.getElementById("cloudState");
  if (status) status.textContent = "正在读取家庭资料…";
  try {
    await pendingWrite;
    if (revision !== syncRevision || stateKey !== profileKey()) return;
    if (cloudReady && syncError) {
      if (!confirm("本设备有未同步的更改。要将这份成长档案上传到当前家庭吗？将覆盖该家庭在其他设备上更新的成长记录，零用钱账本不受影响。")) {
        if (status) status.textContent = syncError;
        return;
      }
      await cloud.push(state);
      if (revision !== syncRevision || stateKey !== profileKey()) return;
    }
    const remote = await cloud.pull();
    if (revision !== syncRevision || stateKey !== profileKey()) return;
    // 先在账本注册的家庭可能还没有成长资料。不能用旧本机档案填充新家庭。
    if (remote && Object.keys(remote.data).length) {
      state = normalizeState(remote.data);
      localStorage.setItem(stateKey, JSON.stringify(state));
    }
    cloudReady = true;
    syncError = "";
    updateHeader();
    if (currentView !== "lesson") setView(currentView);
    toast("家庭资料已同步");
  } catch (err) {
    if (revision !== syncRevision) return;
    if (stateKey !== profileKey()) selectProfile();
    else {
      if (!cloudReady) syncError = err.message + " 请点立即同步重试。";
      if (status) status.textContent = syncError || err.message;
    }
    toast(err.message);
  }
}
async function cloudSignOut() {
  if (pendingWrite) {
    const button = document.querySelector("[data-action=cloud-signout]");
    if (button) {
      button.disabled = true;
      button.textContent = "正在保存…";
    }
    const owner = stateKey;
    while (pendingWrite && stateKey === owner) await pendingWrite;
    if (stateKey !== owner || stateKey !== profileKey()) return;
  }
  if (cloudReady && syncError && !confirm("成长资料还没上传。下次登录时云端资料可能会覆盖本设备的更改。仍要退出吗？")) {
    renderParent();
    return;
  }
  window.starbudCloud.signOut();
  clearRecovery();
  selectProfile();
  toast("已退出家庭账号，切回本机档案");
}
function saveGoals() {
  document.querySelectorAll("[data-goal]").forEach(input => state.weeklyGoals[input.dataset.goal]=Math.max(0,Number(input.value)||0));
  saveState(); renderParent(); toast("周目标已保存");
}
function saveSettings() {
  state.profile.childName = document.getElementById("settingName").value.trim() || "宝贝";
  state.profile.age = Number(document.getElementById("settingAge").value) || 4;
  state.profile.petName = document.getElementById("settingPet").value.trim() || "小芽";
  state.profile.dailyGoal = Number(document.getElementById("settingGoal").value) || 5;
  saveState(); renderParent(); toast("设置已保存");
}

document.addEventListener("click", e => {
  if (stateKey !== STORAGE_KEY && !cloudReady && e.target.closest(
    "[data-task],[data-habit],[data-next-question],[data-finish-lesson],[data-pet],[data-toggle-content],[data-save-content],[data-save-moment],[data-save-habit],[data-delete-moment],[data-schedule],[data-practice],[data-action^=save-],[data-action=reset-data]"
  )) {
    e.preventDefault();
    toast(syncError ? "请先到家长中心的设置中同步家庭资料" : "正在读取家庭资料，请稍后再试");
    return;
  }
  if (e.target.closest('[value="cancel"]')) { e.preventDefault(); document.getElementById("modal").close(); return; }
  const view = e.target.closest("[data-view]")?.dataset.view; if (view) return setView(view);
  const task = e.target.closest("[data-task]")?.dataset.task; if (task) return toggleTask(task);
  const habit = e.target.closest("[data-habit]")?.dataset.habit; if (habit) return toggleHabit(habit);
  const lesson = e.target.closest("[data-lesson]")?.dataset.lesson; if (lesson) return openLesson(lesson);
  const answerButton = e.target.closest("[data-answer]"); if (answerButton) return renderMathQuestion(answerButton.dataset.mathId,Number(answerButton.dataset.question),answerButton.dataset.answer);
  const nextButton = e.target.closest("[data-next-question]"); if (nextButton) { const item=getContent(nextButton.dataset.nextQuestion),index=Number(nextButton.dataset.nextIndex); return index>=item.questions.length?finishPractice(item.id):renderMathQuestion(item.id,index); }
  const finishLesson = e.target.closest("[data-finish-lesson]")?.dataset.finishLesson; if (finishLesson) return finishPractice(finishLesson);
  const speakButton = e.target.closest("[data-speak]"); if (speakButton) return speakLesson(speakButton.dataset.speak);
  const module = e.target.closest("[data-module]")?.dataset.module; if (module) return renderModuleLesson(module);
  const tab = e.target.closest("[data-parent-tab]")?.dataset.parentTab; if (tab) return setParentTab(tab);
  const pet = e.target.closest("[data-pet]")?.dataset.pet; if (pet) return carePet(pet);
  const edit = e.target.closest("[data-edit-content]")?.dataset.editContent; if (edit) return openContentModal(getContent(edit));
  const toggle = e.target.closest("[data-toggle-content]")?.dataset.toggleContent; if (toggle) { const c=getContent(toggle); c.active=!c.active; saveState(); return renderParent(); }
  const save = e.target.closest("[data-save-content]"); if (save) { e.preventDefault(); return saveContent(save.dataset.saveContent); }
  const saveMomentButton = e.target.closest("[data-save-moment]"); if (saveMomentButton) { e.preventDefault(); return saveMoment(); }
  const saveHabitButton = e.target.closest("[data-save-habit]"); if (saveHabitButton) { e.preventDefault(); return saveHabit(); }
  const deleteMomentButton = e.target.closest("[data-delete-moment]"); if (deleteMomentButton) return deleteMoment(deleteMomentButton.dataset.deleteMoment);
  const action = e.target.closest("[data-action]")?.dataset.action;
  if (action === "all-modules" || action === "back-modules") return setView("modules");
  if (action === "add-content") return openContentModal();
  if (action === "save-settings") return saveSettings();
  if (action === "save-goals") return saveGoals();
  if (action === "add-moment") return openMomentModal();
  if (action === "add-habit") return openHabitModal();
  if (action === "practice-try") return toast("跟着示范做一遍，再点完成");
  const mode = e.target.closest("[data-cloud-mode]")?.dataset.cloudMode;
  if (mode && !authBusy) {
    document.getElementById("cloudPanel").outerHTML = cloudPanel(mode);
    return;
  }
  if (action === "sync-now") return syncNow();
  if (action === "cloud-signout") return cloudSignOut();
  if (action === "reset-data") { if(confirm("确定恢复示例数据吗？当前记录会被清除。")){state=structuredClone(seed);saveState();renderParent();} }
  if (e.target.closest("[data-practice]")) { state.rewards.stars++; saveState(); toast("认真尝试也值得一颗星 ⭐"); setView("modules"); }
});
document.addEventListener("change", e => {
  if (e.target.matches("[data-schedule]")) scheduleContent(e.target.dataset.schedule,e.target.checked);
  if (e.target.id === "planDate") { planDate=e.target.value || todayKey(); renderParent(); }
});
document.getElementById("mobileMenu").addEventListener("click",()=>document.querySelector(".sidebar").classList.toggle("open"));
document.getElementById("quickPet").addEventListener("click",()=>setView("pet"));

window.addEventListener("cloud-error", event => {
  if (stateKey !== profileKey()) {
    clearRecovery();
    selectProfile();
  }
  toast(event.detail);
});
window.addEventListener("pageshow", event => { if (event.persisted) location.reload(); });
buildNav(); updateHeader(); setView("today");
if (window.starbudCloud?.isSignedIn()) syncNow();
