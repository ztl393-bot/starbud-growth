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
  contents: [
    { id: "e1", module: "english", title: "My Family", detail: "mom, dad, baby；I love my family.", difficulty: "启蒙", emoji: "👨‍👩‍👧", active: true },
    { id: "e2", module: "english", title: "Colors", detail: "red, blue, yellow, green", difficulty: "启蒙", emoji: "🌈", active: true },
    { id: "c1", module: "literacy", title: "大、小、人", detail: "看图识字并组成简单词语", difficulty: "启蒙", emoji: "🀄", active: true },
    { id: "p1", module: "poetry", title: "咏鹅", detail: "唐·骆宾王", difficulty: "简单", emoji: "🦢", active: true },
    { id: "m1", module: "math", title: "5以内数量配对", detail: "数一数，选择正确数字", difficulty: "启蒙", emoji: "🍎", active: true },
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
    moments: saved.moments || []
  };
}
function loadState() {
  try {
    return normalizeState(JSON.parse(localStorage.getItem(STORAGE_KEY)));
  } catch { return structuredClone(seed); }
}
function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  window.starbudCloud?.schedulePush(state);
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
    <button class="nav-item" data-view="modules"><span>🧩</span><b>学习乐园</b></button>
    <button class="nav-item" data-view="growth"><span>🌳</span><b>成长档案</b></button>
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
  const titles = { today: "今天", modules: "学习乐园", growth: "成长档案", pet: `我的${state.profile.petName}`, parent: "家长中心", lesson: "一起学习" };
  document.getElementById("pageTitle").textContent = titles[view] || "星芽成长台";
  if (view === "today") renderToday();
  else if (view === "modules") renderModules();
  else if (view === "growth") renderGrowth();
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
  return `<article class="task-card ${t.done ? "done" : ""}" style="--tint:${m.accent}18"><div class="task-icon">${t.content.emoji || m.icon}</div><div><span class="pill">${m.label}</span><h3>${escapeHtml(t.content.title)}</h3><p>${escapeHtml(t.content.detail)}</p></div><button class="complete-btn" data-task="${t.id}" aria-label="${t.done ? "取消完成" : "完成任务"}">✓</button></article>`;
}
function moduleCard(key, m) {
  const count = state.contents.filter(x => x.module === key && x.active).length;
  return `<article class="module-card" style="--accent:${m.accent};--tint:${m.accent}18"><div class="module-icon">${m.icon}</div><h3>${m.label}</h3><p>${m.description} · ${count}项内容</p><button data-module="${key}">开始探索 →</button></article>`;
}
function renderModules() {
  document.getElementById("appContent").innerHTML = `<div class="welcome"><div><h2>选择今天想探索的内容</h2><p>兴趣是最好的开始，学一会儿也很棒。</p></div></div><div class="grid module-grid">${Object.entries(moduleMeta).map(([k,v]) => moduleCard(k,v)).join("")}</div>`;
}
function renderModuleLesson(module) {
  const items = state.contents.filter(x => x.module === module && x.active); const meta = moduleMeta[module];
  document.getElementById("pageTitle").textContent = meta.label;
  if (!items.length) { document.getElementById("appContent").innerHTML = `<div class="empty">这个课程还没有内容，请让家长添加。</div>`; return; }
  const item = items[Math.floor(Math.random()*items.length)];
  document.getElementById("appContent").innerHTML = `<div class="practice"><div class="section-head"><div><h2>${meta.icon} ${meta.label}</h2><p>${escapeHtml(item.difficulty)}</p></div><button class="secondary" data-action="back-modules">返回</button></div><article class="lesson-card"><div class="lesson-emoji">${item.emoji || meta.icon}</div><h2>${escapeHtml(item.title)}</h2><p>${escapeHtml(item.detail)}</p><div class="answer-options"><button class="option" data-practice="try">我来试一试</button><button class="option" data-practice="done">我学会了</button></div></article></div>`;
}
function toggleTask(id) {
  const t = state.tasks.find(x => x.id === id); if (!t) return;
  t.done = !t.done;
  if (t.done) { state.rewards.stars += 1; state.records.push({ id: crypto.randomUUID(), taskId: t.id, contentId: t.contentId, date: new Date().toISOString(), result: "完成" }); toast("完成啦，得到 1 颗星 ⭐"); }
  else { state.rewards.stars = Math.max(0, state.rewards.stars - 1); const idx = state.records.map(x=>x.taskId).lastIndexOf(t.id); if (idx >= 0) state.records.splice(idx,1); }
  const all = todayTasks(); state.rewards.streak = all.length && all.every(x=>x.done) ? Math.max(1,state.rewards.streak) : state.rewards.streak;
  saveState(); renderToday();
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
function cloudPanel() {
  const cloud = window.starbudCloud;
  if (cloud?.isSignedIn()) return `<div class="section-head"><div><h3>☁️ 云同步</h3><p>已登录：${escapeHtml(cloud.userEmail())}</p></div></div><div class="panel"><p><span class="pill">同步已开启</span> 修改内容后会自动上传，其他设备登录同一账号即可获取数据。</p><div class="settings-actions"><button class="primary" data-action="sync-now">立即同步</button><button class="secondary" data-action="cloud-signout">退出登录</button></div></div>`;
  return `<div class="section-head"><div><h3>☁️ 开启云同步</h3><p>首次配置 Supabase 项目后，使用家庭邮箱登录</p></div></div><div class="panel"><div class="form-grid"><label class="span-2">Supabase 项目地址<input id="cloudUrl" type="url" value="${escapeHtml(cloud?.config?.url||"")}" placeholder="https://xxxx.supabase.co"></label><label class="span-2">公开密钥（anon key）<textarea id="cloudKey" placeholder="eyJ...">${escapeHtml(cloud?.config?.anonKey||"")}</textarea></label><label>家庭邮箱<input id="cloudEmail" type="email" autocomplete="email" placeholder="name@example.com"></label><label>密码<input id="cloudPassword" type="password" minlength="6" autocomplete="current-password" placeholder="至少6位"></label></div><div class="settings-actions"><button class="primary" data-action="cloud-signin">登录并同步</button><button class="secondary" data-action="cloud-signup">首次注册</button></div></div>`;
}
function parentPane() {
  if (parentTab === "overview") {
    const doneToday = todayTasks().filter(x=>x.done).length;
    return `<div class="grid stats"><div class="stat-card"><small>今日完成</small><strong>${doneToday}/${todayTasks().length}</strong></div><div class="stat-card"><small>累计学习</small><strong>${state.records.length}</strong></div><div class="stat-card"><small>内容数量</small><strong>${state.contents.length}</strong></div><div class="stat-card"><small>可用星星</small><strong>${state.rewards.stars}</strong></div></div><div class="section-head"><div><h3>最近完成</h3><p>自动记录孩子完成的内容</p></div></div>${recordsTable(state.records.slice(-5).reverse())}`;
  }
  if (parentTab === "content") return `<div class="section-head"><div><h3>课程内容库</h3><p>内容保存在当前浏览器，可随时维护</p></div><button class="primary" data-action="add-content">＋ 添加内容</button></div>${contentTable()}`;
  if (parentTab === "schedule") {
    const plannedIds = new Set(tasksForDate(planDate).map(x=>x.contentId));
    return '<div class="section-head plan-head"><div><h3>安排学习任务</h3><p>可提前安排本周任意一天，建议每天 3–6 项</p></div><label>计划日期<input id="planDate" type="date" value="'+planDate+'"></label></div><div class="table-wrap"><table><thead><tr><th>加入</th><th>课程</th><th>内容</th><th>难度</th></tr></thead><tbody>'+state.contents.filter(x=>x.active).map(x=>'<tr><td><input type="checkbox" data-schedule="'+x.id+'" '+(plannedIds.has(x.id)?'checked':'')+'></td><td>'+moduleMeta[x.module].icon+' '+moduleMeta[x.module].label+'</td><td><b>'+escapeHtml(x.title)+'</b><br><small>'+escapeHtml(x.detail)+'</small></td><td>'+escapeHtml(x.difficulty)+'</td></tr>').join('')+'</tbody></table></div>';
  }
  if (parentTab === "goals") return '<div class="section-head"><div><h3>每周成长目标</h3><p>目标是节奏提醒，不用于比较和排名</p></div></div><div class="goal-settings">'+Object.entries(moduleMeta).map(([key,m])=>'<label><span>'+m.icon+' '+m.label+'</span><input type="number" min="0" max="14" value="'+Number(state.weeklyGoals[key]||0)+'" data-goal="'+key+'"><small>本周已完成 '+moduleProgress(key)+' 次</small></label>').join('')+'</div><div class="settings-actions"><button class="primary" data-action="save-goals">保存周目标</button></div>';
  if (parentTab === "records") return `<div class="section-head"><div><h3>学习记录</h3><p>这里记录每一次任务完成情况</p></div></div>${recordsTable(state.records.slice().reverse())}`;
  return `<div class="section-head"><div><h3>基础设置</h3><p>登录云端后，手机和电脑会共享同一份数据</p></div></div><div class="form-grid"><label>孩子称呼<input id="settingName" value="${escapeHtml(state.profile.childName)}"></label><label>年龄<input id="settingAge" type="number" min="2" max="12" value="${state.profile.age}"></label><label>宠物名字<input id="settingPet" value="${escapeHtml(state.profile.petName)}"></label><label>每日建议任务数<input id="settingGoal" type="number" min="1" max="10" value="${state.profile.dailyGoal}"></label></div><div class="settings-actions"><button class="primary" data-action="save-settings">保存设置</button><button class="danger" data-action="reset-data">恢复示例数据</button></div>${cloudPanel()}`;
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
async function cloudAuth(mode) {
  const url = document.getElementById("cloudUrl")?.value.trim();
  const key = document.getElementById("cloudKey")?.value.trim();
  const email = document.getElementById("cloudEmail")?.value.trim();
  const password = document.getElementById("cloudPassword")?.value;
  if (!url || !key || !email || !password) return toast("请完整填写云项目、邮箱和密码");
  if (password.length < 6) return toast("密码至少需要6位");
  try {
    window.starbudCloud.configure(url, key);
    const result = mode === "signup" ? await window.starbudCloud.signUp(email, password) : await window.starbudCloud.signIn(email, password);
    if (!result.access_token) return toast("注册成功，请先查收邮件完成验证");
    await reconcileCloud(); renderParent(); toast("云同步已开启");
  } catch (error) { toast(error.message); }
}

async function reconcileCloud() {
  const remote = await window.starbudCloud.pull();
  if (remote?.data) { state = normalizeState(remote.data); localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); updateHeader(); }
  else await window.starbudCloud.push(state);
}

async function syncNow() {
  try { await reconcileCloud(); if (currentView === "parent") renderParent(); toast("已与云端同步"); }
  catch (error) { toast(error.message); }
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
  if (e.target.closest('[value="cancel"]')) { e.preventDefault(); document.getElementById("modal").close(); return; }
  const view = e.target.closest("[data-view]")?.dataset.view; if (view) return setView(view);
  const task = e.target.closest("[data-task]")?.dataset.task; if (task) return toggleTask(task);
  const module = e.target.closest("[data-module]")?.dataset.module; if (module) return renderModuleLesson(module);
  const tab = e.target.closest("[data-parent-tab]")?.dataset.parentTab; if (tab) return setParentTab(tab);
  const pet = e.target.closest("[data-pet]")?.dataset.pet; if (pet) return carePet(pet);
  const edit = e.target.closest("[data-edit-content]")?.dataset.editContent; if (edit) return openContentModal(getContent(edit));
  const toggle = e.target.closest("[data-toggle-content]")?.dataset.toggleContent; if (toggle) { const c=getContent(toggle); c.active=!c.active; saveState(); return renderParent(); }
  const save = e.target.closest("[data-save-content]"); if (save) { e.preventDefault(); return saveContent(save.dataset.saveContent); }
  const saveMomentButton = e.target.closest("[data-save-moment]"); if (saveMomentButton) { e.preventDefault(); return saveMoment(); }
  const deleteMomentButton = e.target.closest("[data-delete-moment]"); if (deleteMomentButton) return deleteMoment(deleteMomentButton.dataset.deleteMoment);
  const action = e.target.closest("[data-action]")?.dataset.action;
  if (action === "all-modules" || action === "back-modules") return setView("modules");
  if (action === "add-content") return openContentModal();
  if (action === "save-settings") return saveSettings();
  if (action === "save-goals") return saveGoals();
  if (action === "add-moment") return openMomentModal();
  if (action === "cloud-signin") return cloudAuth("signin");
  if (action === "cloud-signup") return cloudAuth("signup");
  if (action === "sync-now") return syncNow();
  if (action === "cloud-signout") { window.starbudCloud.signOut(); renderParent(); return toast("已退出云同步"); }
  if (action === "reset-data") { if(confirm("确定恢复示例数据吗？当前记录会被清除。")){state=structuredClone(seed);saveState();renderParent();} }
  if (e.target.closest("[data-practice]")) { state.rewards.stars++; saveState(); toast("认真尝试也值得一颗星 ⭐"); setView("modules"); }
});
document.addEventListener("change", e => {
  if (e.target.matches("[data-schedule]")) scheduleContent(e.target.dataset.schedule,e.target.checked);
  if (e.target.id === "planDate") { planDate=e.target.value || todayKey(); renderParent(); }
});
document.getElementById("mobileMenu").addEventListener("click",()=>document.querySelector(".sidebar").classList.toggle("open"));
document.getElementById("quickPet").addEventListener("click",()=>setView("pet"));

window.addEventListener("cloud-error", event => toast(event.detail));
buildNav(); updateHeader(); setView("today");
if (window.starbudCloud?.isSignedIn()) syncNow();
