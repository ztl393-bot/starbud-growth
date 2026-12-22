(() => {
  "use strict";

  // 私人入口只在 URL 片段中传入插画密钥。解析后立即从地址栏移除。
  // 不使用账号密码，不向家庭数据表写入图片或密钥。
  const fragment = location.hash.match(/^#cover=([A-Za-z0-9_-]{43})$/);
  let pending = fragment?.[1];
  if (location.hash.startsWith("#cover=")) {
    history.replaceState(history.state, "", location.pathname + location.search);
  }
  // 再次从同一标签页打开私人链接时，浏览器可能只更新片段。
  window.addEventListener("hashchange", () => {
    if (/^#cover=[A-Za-z0-9_-]{43}$/.test(location.hash)) location.reload();
  });
  const image = document.querySelector(".ice-girl");
  const ledger = document.querySelector("#ledger");
  let generation = 0;
  let activeUrl;

  // 独立于收支数据库，保存成功验证的插画，按本机或家庭账号隔离。
  function localImage(scope, blob) {
    return new Promise((resolve, reject) => {
      const open = indexedDB.open("starbud-wallet-covers", 1);
      open.onupgradeneeded = () => open.result.createObjectStore("images");
      open.onerror = open.onblocked = () => reject(new Error("插画存储不可用"));
      open.onsuccess = () => {
        const db = open.result;
        try {
          const transaction = db.transaction("images", blob ? "readwrite" : "readonly");
          const store = transaction.objectStore("images");
          const request = blob ? store.put(blob, scope) : store.get(scope);
          transaction.oncomplete = () => resolve(request.result);
          transaction.onabort = () => reject(transaction.error);
        } catch (error) {
          reject(error);
        } finally {
          db.close();
        }
      };
    });
  }

  async function openCover(encoded) {
    const raw = atob(encoded.replace(/-/g, "+").replace(/_/g, "/") + "=");
    const key = await crypto.subtle.importKey("raw", Uint8Array.from(raw, c => c.charCodeAt(0)),
      "AES-GCM", false, ["decrypt"]);
    const response = await fetch("./assets/wallet-cover-v1.bin", {
      credentials:"omit", cache:"no-store", redirect:"error", mode:"same-origin", referrerPolicy:"no-referrer"
    });
    if (!response.ok) throw new Error("插画暂不可用");
    const file = new Uint8Array(await response.arrayBuffer());
    const data = await crypto.subtle.decrypt({name:"AES-GCM", iv:file.slice(0,12)}, key, file.subarray(12));
    return new Blob([data], {type:"image/png"});
  }

  function hide() {
    generation++;
    ledger.classList.remove("has-cover");
    image.hidden = true;
    image.removeAttribute("src");
    if (activeUrl) URL.revokeObjectURL(activeUrl);
    activeUrl = null;
  }

  async function show(account, tell) {
    hide();
    const id = generation;
    const scope = account ? "family:" + account : "device";
    const encoded = pending;
    const saved = await localImage(scope).catch(() => null);
    if (id !== generation) return;
    let blob = saved;
    let fresh = false;
    if (encoded && !saved) {
      try {
        blob = await openCover(encoded);
        fresh = true;
      } catch {
        if (id === generation) tell("插画未能加载，可重新扫码。记账不受影响。");
      }
    }
    if (!blob || id !== generation) return;
    try {
      activeUrl = URL.createObjectURL(blob);
      image.src = activeUrl;
      await image.decode();
    } catch {
      if (id === generation) hide();
      return;
    }
    if (id !== generation) return;
    image.hidden = false;
    ledger.classList.add("has-cover");
    pending = null;
    if (fresh) {
      try {
        await localImage(scope, blob);
      } catch {
        if (id === generation) tell("当前浏览器无法保存插画，下次可重新扫码。");
      }
    }
  }

  window.walletCover = {fromLink: Boolean(pending), hide, show};
})();
