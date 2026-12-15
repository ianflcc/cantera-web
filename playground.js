// Playground: chat with the build agent, preview renders, download files.
(() => {
  const API = (window.PLAYGROUND_API || "https://cantera-playground.onrender.com").replace(/\/$/, "");
  const COLD_START_MS = 5000;
  const REQUEST_TIMEOUT_MS = 360000;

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
      limit: "You reached today's message limit. Come back tomorrow.",
      unavailable: "The agent is not available right now, try again in a moment.",
      network: "Could not reach the server. Check your connection and try again.",
      generic: "Something went wrong. Try again.",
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
      limit: "Llegaste al límite de mensajes de hoy. Vuelve mañana.",
      unavailable: "El agente no está disponible, intenta en un momento.",
      network: "No pude conectar con el servidor. Revisa tu conexión e intenta de nuevo.",
      generic: "Algo salió mal. Intenta de nuevo.",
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
  let renders = {};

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

  function showView(view) {
    document.querySelectorAll(".pg-tabs [data-view]").forEach((b) =>
      b.setAttribute("aria-selected", String(b.dataset.view === view)));
    const img = $("pg-render");
    img.src = renders[view];
    img.alt = view;
  }

  function showBuild(d) {
    const stamp = `?t=${Date.now()}`;
    renders = Object.fromEntries(Object.entries(d.renders).map(([k, u]) => [k, API + u + stamp]));
    $("pg-empty").hidden = true;
    $("pg-result").hidden = false;
    showView("iso");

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
      try { return t().buildFail + (await res.json()).detail; } catch (e) { return t().generic; }
    }
    return t().generic;
  }

  async function sendMessage(text) {
    text = text.trim();
    if (!text || busy) return;
    busy = true;
    sendBtn.disabled = true;
    input.disabled = true;
    addMessage("user", text);
    const pending = addMessage("agent", t().thinking);
    pending.classList.add("is-pending");
    const wake = setTimeout(() => { pending.firstChild.textContent = t().waking; }, COLD_START_MS);
    const ctrl = new AbortController();
    const abort = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS);

    try {
      const res = await fetch(`${API}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session_id: getSession(), message: text }),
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
      showBuild(d);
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
  document.querySelectorAll(".pg-tabs [data-view]").forEach((b) =>
    b.addEventListener("click", () => showView(b.dataset.view)));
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
