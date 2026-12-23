(() => {
  "use strict";

  const $ = selector => document.querySelector(selector);
  const {today, monday, shift, validate, create, parseAmount, summary, format} = window.AllowanceLedger;
  const cloud = window.starbudCloud;
  const cover = window.walletCover;
  const entry = $("#entry");
  const currency = cents => "¥" + format(cents);
  const icon = (name, style = "") => `<svg aria-hidden="true" class="${style}"><use href="#${name}"/></svg>`;
  const monthDay = day => `${+day.slice(5,7)}月${+day.slice(8,10)}日`;
  const periodName = week => {
    const current = monday(today());
    return current === week ? "本周" : shift(current,-7) === week ? "上周" : monthDay(week);
  };
  const getTime = value => new Date(value).toTimeString().slice(0,5);
  const localPref = "starbud-wallet-local-preferred-v1";
  let deviceLink = new URLSearchParams(location.search).get("mode")==="device";
  let mode, owner, book, version, week, seenDay, editing, draft, toastTimer;
  let filter = "all", saving = false, loading = false, requestId = 0, ticket = 0;
  const currentOwner = () => cloud.isSignedIn() ? cloud.session.user.id : null;
  const validPhoto = src => typeof src === "string" && src.startsWith("data:image/jpeg;base64,");

  function tell(message) {
    clearTimeout(toastTimer);
    $("#status").textContent = message;
    toastTimer = setTimeout(() => { $("#status").textContent = ""; }, 2400);
  }

  // 本机账本独立保存，绝不随家庭账号自动上传。读写在同一事务中完成。
  function deviceBook(next, expected) {
    return new Promise((resolve, reject) => {
      const fail = () => reject(Error("无法保存本机账本，请确认浏览器允许存储且空间充足。"));
      const open = indexedDB.open("starbud-device-wallet", 1);
      open.onupgradeneeded = () => open.result.createObjectStore("ledger");
      open.onerror = fail;
      open.onblocked = fail;
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction("ledger", next ? "readwrite" : "readonly");
        const store = tx.objectStore("ledger");
        const read = store.get("book");
        let result;
        read.onsuccess = () => {
          result = read.result || {book:null,version:null};
          if (!next) return;
          if (result.version !== expected) {
            reject(Error("账本已在其他页面修改，请刷新后再试。"));
            tx.abort();
            return;
          }
          result = {book:next,version:(expected || 0)+1};
          store.put(result, "book");
        };
        tx.onabort = fail;
        tx.oncomplete = () => resolve(result);
        db.close();
      };
    });
  }

  let loginView = "login", recoveryOwner = null;

  function clearRecovery() {
    recoveryOwner = null;
    $("#recoveryCode").textContent = $("#copyStatus").textContent = "";
    $("#recoveryPanel").hidden = true;
    $("#loginForm").hidden = $("#deviceAccess").hidden = false;
  }

  function changeLoginView(view) {
    if ((view === "email") !== (loginView === "email")) $("#username").value = "";
    loginView = view;
    const signed = view === "signed", email = view === "email";
    const recovery = view === "recover", signup = view === "signup";
    const [title,hint,action] = {
      login: ["家庭登录","家人登录同一账号，共享账单和商品照片。","登录家庭账本"],
      signup: ["注册家庭账号","用户名限 3 至 24 个汉字、字母、数字、下划线或短横线。注册后请保存家庭恢复码。","注册家庭账号"],
      recover: ["重设密码","输入注册时保存的家庭恢复码。重设后请保存新的恢复码。","重设密码"],
      email: ["原邮箱登录","仅连接原邮箱服务。新用户名账号与旧账本分开保存。","登录家庭账本"],
      signed: ["家庭账本",signed ? cloud.userEmail() : "","打开家庭账本"]
    }[view];
    $("#accessTitle").textContent = title;
    $("#accessHint").textContent = hint;
    $("#loginError").textContent = "";
    $("#login").textContent = action;
    $("#loginOptions").hidden = $("#recover").hidden = view !== "login";
    $("#returnLogin").hidden = signed || view === "login";
    $("#logout").hidden = !signed;
    $("#credentials").hidden = signed;
    $("#usernameLabel").textContent = email ? "家庭邮箱" : "用户名";
    $("#username").type = email ? "email" : "text";
    $("#username").placeholder = email ? "请输入原家庭邮箱" : "请输入家庭用户名";
    $("#recoveryField").hidden = $("#recoveryInput").disabled = !recovery;
    $("#passwordLabel").textContent = recovery ? "新密码" : "密码";
    $("#password").autocomplete = signup || recovery ? "new-password" : "current-password";
    $("#password").minLength = email ? 6 : 5;
    if (email) $("#password").maxLength = 128;
    else $("#password").removeAttribute("maxlength");
    $("#password").placeholder = email ? "请输入原邮箱密码" :
      signup || recovery ? "请设置 5 至 128 个字符" : "请输入密码（5 至 128 个字符）";
    $("#password").value = $("#recoveryInput").value = "";
    setAccessBusy(false);
  }

  function setAccessBusy(busy) {
    $("#credentials").disabled = busy || loginView === "signed";
    $("#gate").querySelectorAll("button").forEach(button => {button.disabled = busy;});
  }

  function showRecovery(code) {
    recoveryOwner = currentOwner();
    $("#loginForm").reset();
    $("#loginForm").hidden = $("#deviceAccess").hidden = true;
    $("#recoveryHint").textContent = (loginView === "recover" ? "旧恢复码已失效。" : "") +
      "此码只显示一次，可用于重设密码。请单独妥善保管，不要发给他人。";
    $("#recoveryCode").textContent = code;
    $("#recoveryPanel").hidden = false;
    setAccessBusy(false);
    $("#recoveryTitle").focus();
  }

  function showLogin(error = "") {
    ticket++;
    cover?.hide();
    document.querySelectorAll("dialog[open]").forEach(dialog => dialog.close());
    book = version = owner = mode = draft = editing = null;
    $("#ledger").hidden = true;
    $("#rows").replaceChildren();
    $("#photoDraft").replaceChildren();
    $("#fullPhoto").replaceChildren();
    $("#purchase").reset();
    $("#gate").hidden = false;
    clearRecovery();
    changeLoginView(cloud.isSignedIn() ? "signed" : "login");
    $("#loginError").textContent = error;
  }

  function checkPassword() {
    const field = $("#password");
    const email = loginView === "email";
    const length = email ? field.value.length : [...field.value].length;
    if (length >= field.minLength && length <= 128) return true;
    $("#loginError").textContent = length > 128 ? "密码不能超过 128 个字符。" :
      email ? "原邮箱密码至少需要 6 个字符。" : "密码至少需要 5 个字符，请再输入 " + (5 - length) + " 个。";
    field.focus();
    return false;
  }
  $("#password").addEventListener("invalid", event => {
    if (event.target.validity.tooShort) {
      event.preventDefault();
      checkPassword();
    }
  });

  async function authenticate() {
    const username = $("#username").value.trim();
    const remember = $("#remember").checked;
    const recovering = loginView === "recover";
    if (loginView !== "email" && !/^[\p{Script=Han}A-Za-z0-9_-]{3,24}$/u.test(username)) {
      $("#loginError").textContent = "请输入 3 至 24 个汉字、字母、数字、下划线或短横线。";
      return $("#username").focus();
    }
    if (recovering && !$("#recoveryInput").value.trim()) {
      $("#loginError").textContent = "请输入家庭恢复码。";
      return $("#recoveryInput").focus();
    }
    if (!checkPassword()) return;
    const token = ++ticket;
    $("#loginError").textContent = "";
    setAccessBusy(true);
    $("#login").textContent = "正在连接…";
    try {
      const request = recovering
        ? cloud.recover(username,$("#recoveryInput").value.trim(),$("#password").value,remember)
        : loginView === "signup"
          ? cloud.signUp(username,$("#password").value,remember)
          : cloud.signIn(username,$("#password").value,remember);
      $("#password").value = $("#recoveryInput").value = "";
      const result = await request;
      if (token !== ticket) return;
      if (!result?.access_token || !currentOwner()) throw Error("未能登录家庭账号，请稍后重试。");
      if (result.recovery_code) return showRecovery(result.recovery_code);
      if (recovering || loginView === "signup") return showLogin("未收到恢复码，请检查家庭服务。");
      access("family");
    } catch (error) {
      if (token !== ticket) return;
      changeLoginView(cloud.isSignedIn() ? "signed" : loginView);
      $("#loginError").textContent = /invalid login/i.test(error.message) ? "账号或密码不正确，请重新输入。" :
        /email not confirmed/i.test(error.message) ? "请先在邮箱中确认注册。" :
        error instanceof TypeError ? "暂时无法连接家庭服务，请稍后再试。" : error.message;
    }
  }

  async function access(target) {
    const token = ++ticket;
    $("#loginError").textContent = "";
    setAccessBusy(true);
    $("#login").textContent = "正在打开账本…";
    try {
      const family = target === "family";
      const account = family ? currentOwner() : null;
      if (family && !account) return showLogin();
      const read = () => family ? cloud.pullAllowance() : deviceBook();
      let record = await read();
      if (token !== ticket) return;
      if (!record.book) {
        const fresh = create(today());
        try {
          record = family ? await cloud.saveAllowance(fresh,record.version) : await deviceBook(fresh,null);
        } catch (error) {
          if (error.code !== "CONFLICT") throw error;
          record = await read();
        }
      }
      if (token !== ticket) return;
      if (family && currentOwner() !== account) return showLogin("家庭账号已变更，请重新登录。");
      book = validate(record.book);
      version = record.version;
      owner = account;
      mode = target;
      week = monday(today());
      filter = "all";
      try {
        if (family) localStorage.removeItem(localPref);
        else if (!deviceLink) localStorage.setItem(localPref,"1");
      } catch {}
      // 本机直达链接不修改家庭会话和原浏览偏好。主动切回家庭后，刷新仍显示家庭账本。
      if (family && deviceLink) {
        deviceLink=false;
        history.replaceState(history.state,"",location.pathname+"?version=10");
      }
      $("#gate").hidden = true;
      $("#ledger").hidden = false;
      $("#loginForm").reset();
      render();
      cover?.show(account, tell);
    } catch (error) {
      if (token !== ticket) return;
      showLogin(error.message);
    }
  }

  $("#loginForm").onsubmit = e => {
    e.preventDefault();
    if ($("#login").disabled) return;
    if (loginView === "signed") access("family");
    else authenticate();
  };
  $("#signup").onclick = () => changeLoginView("signup");
  $("#recover").onclick = () => changeLoginView("recover");
  $("#legacyLogin").onclick = () => changeLoginView("email");
  $("#returnLogin").onclick = () => changeLoginView("login");
  $("#copyRecovery").onclick = async () => {
    const token = ticket;
    try {
      await navigator.clipboard.writeText($("#recoveryCode").textContent);
      if (token === ticket) $("#copyStatus").textContent = "已复制，请妥善保存。";
    } catch {
      if (token === ticket) $("#copyStatus").textContent = "请长按上方恢复码，手动复制。";
    }
  };
  $("#savedCode").onclick = () => {
    if (!recoveryOwner || recoveryOwner !== currentOwner()) return showLogin("账号已变更，请重新登录。");
    clearRecovery();
    changeLoginView("signed");
    access("family");
  };
  $("#logout").onclick = () => { cloud.signOut(); showLogin(); };
  $("#useDevice").onclick = () => access("device");
  $("#account").onclick = () => showLogin();
  $("#refresh").onclick = async () => {
    $("#refresh").disabled = true;
    const token = ticket;
    try {
      const result = mode === "family" ? await cloud.pullAllowance() : await deviceBook();
      if (token !== ticket) return;
      if (!entry.open) {
        book = validate(result.book);
        version = result.version;
        if (week < monday(book.start)) week = monday(today());
        render();
        tell("账本已更新");
      }
    } catch (error) {
      if (error.code === "AUTH") showLogin(error.message);
      else tell(error.message);
    } finally { $("#refresh").disabled = false; }
  };

  function render() {
    const stats = summary(book,week);
    seenDay = today();
    $("#period").textContent = periodName(week);
    $(".total").setAttribute("aria-label",periodName(week)+"收支");
    $("#left").textContent = format(stats.balance);
    $(".large").classList.toggle("hundreds",stats.balance >= 10000);
    $(".large").classList.toggle("long",stats.balance >= 100000);
    $(".large").classList.toggle("extended",stats.balance >= 1000000);
    $("#total").textContent = currency(stats.total);
    $("#spent").textContent = currency(stats.spent);
    $(".breakdown").querySelectorAll("b").forEach(el=>el.classList.toggle("long",stats.total>=1000000));
    $("#fill").style.width = (stats.balance*100/stats.total)+"%";
    const family = mode === "family";
    $("#syncLabel").textContent = family ? "家庭账本 · 已同步" : "本机账本 · 仅此浏览器";
    $("#account").textContent = family ? "账号" : cloud.isSignedIn() ? "家庭账本" : "家庭登录";
    $("#photoNotice").textContent = family ? "照片将压缩后保存到家庭账号" : "照片和账单仅保存在当前浏览器";
    document.querySelectorAll("[data-type]").forEach(el=>el.setAttribute("aria-pressed",el.dataset.type===filter));
    const list = $("#rows");
    list.replaceChildren();
    const expenses = book.expenses.filter(item=>monday(item.day)===week)
      .reverse().sort((a,b)=>b.day.localeCompare(a.day));
    if (filter !== "in") {
      for (const item of expenses) {
        const row = document.createElement("div");
        row.className = "record";
        row.dataset.id = item.id;
        row.innerHTML = `<button class="picture-button"></button><button class="details">
          <span><b></b><small></small></span><strong>−${currency(item.amount)}</strong>${icon("arrow","line")}</button>`;
        const thumbnail = row.querySelector(".picture-button");
        if (!validPhoto(item.photo)) {
          thumbnail.classList.add("no-photo");
          thumbnail.textContent = "加照片";
        } else {
          thumbnail.setAttribute("aria-label", "查看大图，" + item.name);
          displayPhoto(thumbnail,item.photo,item.name);
        }
        row.querySelector("b").textContent = item.name;
        const label = item.day===seenDay ? "今天" : monthDay(item.day);
        row.querySelector("small").textContent = label + (item.createdAt && today(new Date(item.createdAt))===item.day ? " "+getTime(item.createdAt) : "");
        list.append(row);
      }
    }
    if (filter !== "out") {
      list.insertAdjacentHTML("beforeend",`<div class="record in"><span class="item-icon">${icon("income")}</span>
        <span><b>每周零用钱</b><small>${monthDay(week)} 周一</small></span><strong>+${currency(stats.allowance)}</strong><span class="spacer"></span>
      </div>`);
      if (stats.opening) list.insertAdjacentHTML("beforeend",`<div class="carry">上周结余<b>${currency(stats.opening)}</b></div>`);
    }
    if (!expenses.length && filter!=="in") {
      list.insertAdjacentHTML("beforeend",`<div class="empty"><img src="assets/ice-crown.svg" alt="">还没有支出，买了东西就拍照记下来吧</div>`);
    }
  }

  function displayPhoto(container, photo, name) {
    const image = new Image();
    image.className = "photo";
    image.alt = name;
    image.src = photo;
    container.replaceChildren(image);
  }
  function enlarge(photo,name) {
    $("#pictureName").textContent = name || "商品照片";
    displayPhoto($("#fullPhoto"),photo,name || "商品照片");
    $("#picture").showModal();
  }
  $("#picture").onclose = () => $("#fullPhoto").replaceChildren();
  function updatePhoto(photo) {
    draft = validPhoto(photo) ? photo : null;
    const preview = $("#photoDraft");
    preview.classList.toggle("blank",!draft);
    preview.setAttribute("aria-label",draft ? "放大查看商品照片" : "选一张商品照片");
    $("#clearPhoto").hidden = !draft;
    if (draft) displayPhoto(preview,draft,"商品照片");
    else preview.innerHTML = icon("gallery","line");
  }
  function controls() {
    $("#save").disabled = loading || saving;
    $("#save").textContent = saving ? "正在保存…" : loading ? "处理照片中…" : editing ? "保存修改" : "记下这笔支出";
    entry.querySelectorAll("input,button:not(#save)").forEach(el=>{el.disabled=saving;});
  }

  // 只保留重编码后的商品照片，限制大小并移除原片的 EXIF 和位置信息。
  async function compress(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const scale = Math.min(1,640/Math.max(img.naturalWidth,img.naturalHeight));
      const canvas = document.createElement("canvas");
      for (const factor of [1,0.78,0.57,0.4]) {
        canvas.width = Math.max(1,Math.round(img.naturalWidth*scale*factor));
        canvas.height = Math.max(1,Math.round(img.naturalHeight*scale*factor));
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "white";
        ctx.fillRect(0,0,canvas.width,canvas.height);
        ctx.drawImage(img,0,0,canvas.width,canvas.height);
        const data = canvas.toDataURL("image/jpeg",0.78);
        if (validPhoto(data) && data.length<=80000) return data;
      }
      throw Error("图片过大");
    } finally { URL.revokeObjectURL(url); }
  }
  async function selectPhoto(event) {
    const file = event.target.files[0];
    if (!file) return;
    event.target.value = "";
    const id = ++requestId;
    $(".error").textContent = "";
    loading = true;
    controls();
    try {
      if (/svg/i.test(file.type)) throw Error();
      const photo = await compress(file);
      if (id===requestId && entry.open) updatePhoto(photo);
    } catch {
      if (id===requestId) $(".error").textContent="照片读取失败，请换一张 JPG 或 PNG 照片。";
    } finally {
      if (id===requestId) { loading=false; controls(); }
    }
  }
  $("#cameraInput").onchange = $("#albumInput").onchange = selectPhoto;
  $("#takePhoto").onclick = () => $("#cameraInput").click();
  $("#pickPhoto").onclick = () => $("#albumInput").click();
  $("#photoDraft").onclick = () => draft ? enlarge(draft,$("#item").value.trim()) : $("#albumInput").click();
  $("#clearPhoto").onclick = () => {
    requestId++;
    loading=false;
    updatePhoto(null);
    controls();
    $(".error").textContent="";
    $("#remove").textContent="删除";
  };
  entry.onclose = () => {
    if (entry.open) return;
    requestId++;
    draft = editing = null;
    $("#photoDraft").replaceChildren();
  };
  entry.oncancel = event => {if(saving)event.preventDefault();};
  function showForm(item=null) {
    editing=item;
    loading=saving=false;
    controls();
    $("#formTitle").textContent=item ? "修改这笔支出" : "记一笔支出";
    $("#remove").hidden=!item;
    $("#remove").textContent="删除";
    $("#item").value=item?.name || "";
    $("#price").value=item ? format(item.amount) : "";
    $("#day").min=monday(book.start);
    $("#day").max=today();
    $("#day").value=item?.day || (week===monday(today()) ? today() : shift(week,6));
    $(".error").textContent="";
    updatePhoto(item?.photo);
    entry.showModal();
  }

  async function persist(expenses,day,message) {
    if (saving || loading) return;
    const token = ticket;
    try {
      const next = validate({...book,expenses});
      saving=true;
      controls();
      if (mode==="family" && owner!==currentOwner()) return showLogin("请重新登录家庭账号");
      const result = mode==="family" ? await cloud.saveAllowance(next,version) : await deviceBook(next,version);
      if (token!==ticket) return;
      book=result.book;
      version=result.version;
      week=monday(day);
      filter="all";
      entry.close();
      render();
      tell(message+"，还剩 "+currency(summary(book,week).balance));
    } catch (error) {
      if (token!==ticket) return;
      if (error.code==="AUTH") return showLogin(error.message);
      $(".error").textContent=error.message;
    } finally { saving=false; controls(); }
  }
  function warn(message, field) {
    $(".error").textContent=message;
    $(field).focus();
  }
  $("#purchase").onsubmit = event => {
    event.preventDefault();
    if (saving || loading) return;
    const name=$("#item").value.trim();
    const day=$("#day").value;
    if (!name) return warn("请写下买了什么","#item");
    if (!day || day<monday(book.start) || day>today()) return warn("请检查购买日期","#day");
    const amount=parseAmount($("#price").value.trim().replace(/^\./,"0."));
    if (!amount) return warn("请输入大于 0 的金额，最多两位小数","#price");
    const available=summary(book,monday(day)).balance + (editing && monday(editing.day)===monday(day) ? editing.amount : 0);
    if (amount>available) return warn("余额不足，这笔最多可记 "+currency(available),"#price");
    const item={name,day,amount,photo:draft,id:editing?.id || crypto.randomUUID(),createdAt:editing?.createdAt || new Date().toISOString()};
    const expenses=editing ? book.expenses.map(x=>x.id===item.id ? item : x) : [...book.expenses,item];
    persist(expenses,day,editing ? "已修改" : "已记下");
  };
  $("#remove").onclick=()=>{
    if (!editing || saving) return;
    if ($("#remove").textContent==="删除") {
      $("#remove").textContent="确认删除";
      return;
    }
    persist(book.expenses.filter(x=>x.id!==editing.id),editing.day,"已删除");
  };
  $("#purchase").oninput=()=>{
    $(".error").textContent="";
    $("#remove").textContent="删除";
  };
  $("#add").onclick=()=>showForm();
  $("#rows").onclick=event=>{
    const row=event.target.closest("[data-id]");
    if (!row) return;
    const item=book.expenses.find(x=>x.id===row.dataset.id);
    if (event.target.closest(".picture-button") && validPhoto(item.photo)) enlarge(item.photo,item.name);
    else showForm(item);
  };
  $(".filters").onclick=e=>{
    if (!e.target.dataset.type) return;
    filter=e.target.dataset.type;
    render();
  };
  $("#chooseWeek").onclick=()=>{
    const choices=$("#choices");
    choices.replaceChildren();
    for(let day=monday(today());day>=monday(book.start);day=shift(day,-7)){
      const button=document.createElement("button");
      button.dataset.week=day;
      button.setAttribute("aria-pressed",day===week);
      const label = day===monday(today()) || day===shift(monday(today()),-7) ? periodName(day) : day.slice(0,4)+"年";
      button.innerHTML=`<b>${label}</b><span>${monthDay(day)} – ${monthDay(shift(day,6))}</span>${day===week ? icon("check","line") : ""}`;
      choices.append(button);
    }
    $("#weeks").showModal();
  };
  $("#choices").onclick=e=>{
    const option=e.target.closest("[data-week]");
    if (!option) return;
    week=option.dataset.week;
    filter="all";
    $("#weeks").close();
    render();
  };
  document.querySelectorAll("dialog").forEach(dialog=>{
    dialog.querySelector("[data-close]").onclick=()=>dialog.close();
    dialog.onclick=e=>{
      if (e.target===dialog && !saving && e.clientY<dialog.getBoundingClientRect().top) dialog.close();
    };
  });
  function checkDay(){
    if (!book || entry.open || seenDay===today()) return;
    if (week===monday(seenDay)) week=monday(today());
    render();
  }
  setInterval(checkDay,30000);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)checkDay();});
  window.addEventListener("cloud-error",()=>{
    if ((mode === "family" && owner !== currentOwner()) || (recoveryOwner && recoveryOwner !== currentOwner()) ||
        (loginView === "signed" && !mode && !cloud.isSignedIn())) showLogin("家庭账号已变更，请重新登录。");
  });
  window.addEventListener("pageshow",event=>{if(event.persisted)location.reload();});
  if ("serviceWorker" in navigator && location.protocol==="https:") {
    navigator.serviceWorker.register("service-worker.js").catch(()=>{});
  }
  showLogin();
  let preferDevice = false;
  try { preferDevice = localStorage.getItem(localPref) === "1"; } catch {}
  if (deviceLink || preferDevice) access("device");
  else if (cloud.isSignedIn()) access("family");
  else if (cover?.fromLink) access("device");
})();
