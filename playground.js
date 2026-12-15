// Playground: chat with the build agent, 3D preview with block picking, download files.
(() => {
  const API = (window.PLAYGROUND_API || "https://cantera-playground.onrender.com").replace(/\/$/, "");
  const COLD_START_MS = 5000;
  const REQUEST_TIMEOUT_MS = 360000;
  const MAX_PICKS = 5;
  const MAX_MESSAGE_CHARS = 2000;
  const MAX_PACK_BYTES = 60 * 1024 * 1024;

  const T = {
    en: {
      placeholder: "Describe what to build, e.g. a stone tower with a conical wooden roof",
      welcome: "Hi! Tell me what to build and I'll make it with cantera. Then ask for changes: \"taller\", \"add a bridge\".",
      thinking: "thinking…",
      done: "Done.",
      waking: "waking up the server (the first request can take ~30 s)…",
      code: "Python code",
      blocks: "blocks",
      size: "size",
      issues: (n) => `${n} thing(s) flagged by check()`,
      copied: "Copied!",
      buildFail: "I couldn't build that: ",
      tooBig: "That is too big for the playground, which is for small builds (about 64 blocks per side). Ask for a smaller or scaled-down version.",
      limit: "You reached today's message limit. Come back tomorrow.",
      unavailable: "The agent is not available right now, try again in a moment.",
      network: "Could not reach the server. Check your connection and try again.",
      generic: "Something went wrong. Try again.",
      tooLarge: (n) => `Model too large for the web preview (${n} visible blocks). The preview is for small builds; download the files to see it.`,
      pack: {
        "not-zip": "That file is not a .zip or .jar.",
        "no-block-textures": "No block textures found. It needs assets/minecraft/textures/block/ (resource packs and client.jar from 1.13 on).",
        "too-big": "That file is over 60 MB.",
        failed: "Could not load the textures. Try again.",
      },
      examples: ["A stone tower with a conical wooden roof", "A small house with a garden", "A 20-block bridge over water"],
    },
    es: {
      placeholder: "Describe qué construir, p. ej. una torre de piedra con techo cónico de madera",
      welcome: "¡Hola! Dime qué construir y lo hago con cantera. Después pídeme cambios: \"más alta\", \"agrégale un puente\".",
      thinking: "pensando…",
      done: "Listo.",
      waking: "despertando servidor (la primera petición puede tardar ~30 s)…",
      code: "Código Python",
      blocks: "bloques",
      size: "tamaño",
      issues: (n) => `${n} cosa(s) marcadas por check()`,
      copied: "¡Copiado!",
      buildFail: "No pude construir eso: ",
      tooBig: "Eso es demasiado grande para el playground, que es para construcciones pequeñas (unos 64 bloques por lado). Pide una versión más pequeña o a escala.",
      limit: "Llegaste al límite de mensajes de hoy. Vuelve mañana.",
      unavailable: "El agente no está disponible, intenta en un momento.",
      network: "No pude conectar con el servidor. Revisa tu conexión e intenta de nuevo.",
      generic: "Algo salió mal. Intenta de nuevo.",
      tooLarge: (n) => `Modelo demasiado grande para la vista web (${n} bloques visibles). La vista es para cosas pequeñas; descarga los archivos para verlo.`,
      pack: {
        "not-zip": "Ese archivo no es un .zip ni un .jar.",
        "no-block-textures": "No encontré texturas de bloques. Necesita assets/minecraft/textures/block/ (resource packs y client.jar desde la 1.13).",
        "too-big": "Ese archivo pesa más de 60 MB.",
        failed: "No pude cargar las texturas. Intenta de nuevo.",
      },
      examples: ["Una torre de piedra con techo cónico de madera", "Una casita con jardín", "Un puente de 20 bloques sobre agua"],
    },
  };
  const t = () => T[typeof currentLang !== "undefined" && T[currentLang] ? currentLang : "en"];

  const $ = (id) => document.getElementById(id);
  const messages = $("pg-messages");
  const form = $("pg-form");
  const input = $("pg-input");
  const sendBtn = $("pg-send");
  let busy = false;
  let lastCode = "";
  let viewer = null;
  let viewerFailed = false;
  let picks = [];
  let lastSession = null;

  function getSession() {
    try { return sessionStorage.getItem("cantera-pg-session"); } catch (e) { return null; }
  }
  function setSession(id) {
    try { sessionStorage.setItem("cantera-pg-session", id); } catch (e) { /* private mode */ }
  }

  function addMessage(role, text) {
    const el = document.createElement("div");
    el.className = `pg-msg pg-msg-${role}`;
    const p = document.createElement("p");
    p.textContent = text;
    el.appendChild(p);
    messages.appendChild(el);
    messages.scrollTop = messages.scrollHeight;
    return el;
  }

  function addCode(msgEl, code) {
    const d = document.createElement("details");
    const s = document.createElement("summary");
    s.textContent = t().code;
    const pre = document.createElement("pre");
    pre.className = "pg-code";
    pre.textContent = code;
    d.append(s, pre);
    msgEl.appendChild(d);
  }

  async function getViewer() {
    if (viewer || viewerFailed) return viewer;
    try {
      const mod = await import("./viewer.js?v=99a4ced3");
      viewer = await mod.createViewer($("pg-canvas"), togglePick);
      restoreSavedPack();
    } catch (e) {
      viewerFailed = true; // no WebGL, or the CDN is down: the PNG takes over
    }
    return viewer;
  }

  // "Use my textures": the file is read and unzipped in this browser only; the bytes are kept in IndexedDB.
  let customPack = false;
  const packMsg = (text) => { $("pg-pack-msg").hidden = !text; $("pg-pack-msg").textContent = text || ""; };
  const packDb = (mode, run) => new Promise((resolve) => {
    try {
      const open = indexedDB.open("cantera-pg", 1);
      open.onupgradeneeded = () => open.result.createObjectStore("pack");
      open.onerror = () => resolve(null);
      open.onsuccess = () => {
        const req = run(open.result.transaction("pack", mode).objectStore("pack"));
        req.onsuccess = () => resolve(req.result ?? null);
        req.onerror = () => resolve(null);
      };
    } catch (e) { resolve(null); } // no IndexedDB (private mode): the pack lasts for this visit only
  });

  function showPackState(custom) {
    customPack = custom;
    $("pg-pack-reset").hidden = !custom;
    $("pg-credit").hidden = custom;
  }

  async function applyPack(buf, save) {
    const v = await getViewer();
    if (!v) return false;
    try {
      const mod = await import("./packs.js?v=40d285c9");
      v.setPack(await mod.buildAtlas(buf));
      v.setSelection(picks);
      if (save) packDb("readwrite", (st) => st.put(buf, "bytes"));
      showPackState(true);
      packMsg("");
      return true;
    } catch (e) {
      packMsg(t().pack[e && e.code] || t().pack.failed);
      return false;
    }
  }

  async function usePackFile(file) {
    if (!file) return;
    if (file.size > MAX_PACK_BYTES) return packMsg(t().pack["too-big"]);
    await applyPack(await file.arrayBuffer(), true);
  }

  async function restoreSavedPack() {
    const buf = await packDb("readonly", (st) => st.get("bytes"));
    if (buf && !(await applyPack(buf, false))) packDb("readwrite", (st) => st.delete("bytes"));
    packMsg("");
  }

  $("pg-pack").addEventListener("click", () => $("pg-pack-file").click());
  $("pg-pack-file").addEventListener("change", (e) => { usePackFile(e.target.files[0]); e.target.value = ""; });
  $("pg-pack-reset").addEventListener("click", () => {
    if (viewer) { viewer.setPack(null); viewer.setSelection(picks); }
    packDb("readwrite", (st) => st.delete("bytes"));
    showPackState(false);
    packMsg("");
  });
  const dropZone = $("pg-viewer");
  dropZone.addEventListener("dragover", (e) => { e.preventDefault(); dropZone.classList.add("pg-drop"); });
  dropZone.addEventListener("dragleave", () => dropZone.classList.remove("pg-drop"));
  dropZone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropZone.classList.remove("pg-drop");
    usePackFile(e.dataTransfer.files[0]);
  });

  const pickLabel = (b) => `${b.name} (${b.x},${b.y},${b.z})`;
  const samePick = (a, b) => a.x === b.x && a.y === b.y && a.z === b.z;

  function togglePick(block) {
    if (!block) return;
    const i = picks.findIndex((p) => samePick(p, block));
    if (i >= 0) picks.splice(i, 1);
    else if (picks.length < MAX_PICKS) picks.push(block);
    else return;
    renderPicks();
  }

  function clearPicks() {
    picks = [];
    renderPicks();
  }

  function renderPicks() {
    const box = $("pg-picks");
    box.replaceChildren();
    picks.forEach((p) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "pg-pick";
      b.textContent = pickLabel(p);
      b.addEventListener("click", () => togglePick(p));
      box.appendChild(b);
    });
    box.hidden = picks.length === 0;
    if (viewer) viewer.setSelection(picks);
  }

  // The pointed blocks travel as one extra line; the user's text gives way to keep the 2000-char limit.
  function withPicks(text) {
    if (!picks.length) return text;
    const line = `\nBloques señalados: ${picks.map(pickLabel).join(", ")}`;
    return text.slice(0, Math.max(0, MAX_MESSAGE_CHARS - line.length)) + line;
  }

  async function showBuild(d) {
    const stamp = `?t=${Date.now()}`;
    const shell = d.shell;
    const big = !!(shell && shell.too_large);
    const v = shell && !big ? await getViewer() : null;
    const keep = !!v && d.session_id === lastSession && !$("pg-viewer").hidden;
    lastSession = d.session_id;

    $("pg-empty").hidden = true;
    $("pg-result").hidden = false;
    $("pg-toolarge").hidden = !big;
    $("pg-toolarge").textContent = big ? t().tooLarge(shell.total) : "";
    $("pg-viewer").hidden = !v;
    $("pg-note").hidden = !v;
    $("pg-pack-box").hidden = !v;
    const img = $("pg-render");
    img.hidden = !!v || big || !d.renders.iso;
    if (!img.hidden) img.src = API + d.renders.iso + stamp;
    if (v) v.load(shell, keep);
    else clearPicks();

    const [x, y, z] = d.stats.dims;
    const stats = $("pg-stats");
    stats.replaceChildren();
    [[t().size, `${x} × ${y} × ${z}`], [t().blocks, d.stats.blocks.toLocaleString()]].forEach(([k, v]) => {
      const box = document.createElement("div");
      const dt = document.createElement("dt");
      const dd = document.createElement("dd");
      dt.textContent = k;
      dd.textContent = v;
      box.append(dt, dd);
      stats.appendChild(box);
    });

    const mats = $("pg-materials");
    mats.replaceChildren();
    d.stats.materials.slice(0, 6).forEach(([name, n]) => {
      const chip = document.createElement("span");
      chip.textContent = `${name.replace(/_/g, " ")} · ${n.toLocaleString()}`;
      mats.appendChild(chip);
    });

    const issues = $("pg-issues");
    issues.hidden = d.stats.issues.length === 0;
    issues.textContent = d.stats.issues.length ? t().issues(d.stats.issues.length) : "";

    $("pg-dl-schem").href = API + d.files.schem;
    $("pg-dl-litematic").href = API + d.files.litematic;
    $("pg-dl-py").href = API + d.files.py;
    lastCode = d.code;
  }

  async function errorText(res) {
    if (res.status === 429) return t().limit;
    if (res.status === 503) return t().unavailable;
    if (res.status === 422) {
      try {
        const detail = (await res.json()).detail;
        return /too big|too large/i.test(detail) ? t().tooBig : t().buildFail + detail;
      } catch (e) { return t().generic; }
    }
    return t().generic;
  }

  async function sendMessage(text) {
    text = text.trim();
    if (!text || busy) return;
    busy = true;
    sendBtn.disabled = true;
    input.disabled = true;
    addMessage("user", withPicks(text));
    const pending = addMessage("agent", t().thinking);
    pending.classList.add("is-pending");
    const wake = setTimeout(() => { pending.firstChild.textContent = t().waking; }, COLD_START_MS);
    const ctrl = new AbortController();
    const abort = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS);

    const outgoing = withPicks(text);
    try {
      const res = await fetch(`${API}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session_id: getSession(), message: outgoing }),
        signal: ctrl.signal,
      });
      if (!res.ok) {
        pending.firstChild.textContent = await errorText(res);
        pending.classList.add("is-error");
        return;
      }
      const d = await res.json();
      setSession(d.session_id);
      pending.firstChild.textContent = d.reply || t().done;
      addCode(pending, d.code);
      clearPicks();
      await showBuild(d);
    } catch (e) {
      pending.firstChild.textContent = t().network;
      pending.classList.add("is-error");
    } finally {
      clearTimeout(wake);
      clearTimeout(abort);
      pending.classList.remove("is-pending");
      busy = false;
      input.disabled = false;
      input.focus();
      sendBtn.disabled = !input.value.trim();
    }
  }
  window.sendMessage = sendMessage;

  function applyLocale() {
    input.placeholder = t().placeholder;
    const ex = $("pg-examples");
    ex.replaceChildren();
    t().examples.forEach((text) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "pg-chip";
      b.textContent = text;
      b.addEventListener("click", () => sendMessage(text));
      ex.appendChild(b);
    });
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = input.value;
    input.value = "";
    sendMessage(text);
  });
  input.addEventListener("input", () => { sendBtn.disabled = busy || !input.value.trim(); });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); }
  });
  $("pg-copy").addEventListener("click", async () => {
    const btn = $("pg-copy");
    try { await navigator.clipboard.writeText(lastCode); } catch (e) {
      const ta = document.createElement("textarea");
      ta.value = lastCode;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    const old = btn.innerHTML;
    btn.textContent = t().copied;
    setTimeout(() => { btn.innerHTML = old; }, 1500);
  });
  document.querySelectorAll(".lang-btn").forEach((b) => b.addEventListener("click", applyLocale));

  applyLocale();
  addMessage("agent", t().welcome);
})();
