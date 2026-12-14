const TRANSLATIONS = {
  en: {
    "nav.home": "Overview",
    "nav.pillars": "Workflows",
    "nav.showcase": "Engine",
    "nav.specs": "World export",
    "nav.guides": "Guides",
    "nav.about": "About",
    "nav.worlds": "World export",
    "nav.formats": "Formats",
    "nav.python": "Python & MCP",
    "nav.quickstart": "Get started",
    "nav.playground": "Playground",
    "nav.cli": "CLI reference",
    "nav.editor": "Desktop editor",
    "nav.faq": "FAQ",
    "nav.github": "GitHub",
    "footer.product": "PRODUCT",
    "footer.learn": "LEARN",
    "footer.project": "PROJECT",
    "explore.kicker": "START HERE",
    "explore.title": "Pick a page, start building.",
    "explore.subtitle": "From your first conversion to the full flag list — every page is short and practical.",
    "pages.learnMore": "Explore this workflow ↗",
    "nav.releases": "Releases",
    "hero.eyebrow": "RUST · MINECRAFT JAVA 1.20+ · MIT / APACHE-2.0",
    "hero.title": "Carve 3D models and code into Minecraft worlds.",
    "hero.lead":
      "Convert glTF/GLB, OBJ, and STL meshes—or generate massive procedural structures from Python and AI agents—and export directly to .schem, .litematic, or Anvil.",
    "hero.ctaPrimary": "Download Releases",
    "hero.ctaSecondary": "Explore Repository",
    "common.copy": "Copy",
    "common.copied": "Copied",
    "preview.cliNote":
      "Counts survival stacks of 64 automatically. Never overwrites without --force.",
    "preview.guiNote":
      "wgpu 3D preview, 17×17×17 brush, X/Y/Z mirror, and real textures from your client jar.",
    "preview.pyNote":
      "Rust-backed sparse 16³ sections. Releases the GIL and runs in parallel.",
    "pillars.kicker": "THREE ENTRY POINTS",
    "pillars.title": "One engine, three ways to build.",
    "pillars.subtitle":
      "Whether you start from an existing 3D mesh, sculpt interactively, or script entire landscapes with an AI agent, everything shares the same Rust core.",
    "pillars.cliTitle": "Fast 3D Model Converter",
    "pillars.cliDesc":
      "Convert glTF/GLB, OBJ (with .mtl and textures), and STL meshes into .schem or .litematic. Control height, scale, hollow or solid fill, and block palettes from the terminal.",
    "pillars.cliItem1": "Built-in presets: survival, concrete, terracotta, wool",
    "pillars.cliItem2": "Custom .txt palettes and resource-pack color tables",
    "pillars.cliItem3": "Target any Minecraft Java version (1.20+)",
    "pillars.guiTitle": "cantera-gui 3D Editor",
    "pillars.guiDesc":
      "Inspect and refine builds in real time before exporting. Open 3D models, existing .schem/.litematic files, or saved .cantera projects with a GPU-accelerated wgpu viewport.",
    "pillars.guiItem1": "Place, Remove, Paint, Eyedropper, and Box Select tools",
    "pillars.guiItem2": "Brushes up to 17×17×17 with X/Y/Z mirror & undo/redo",
    "pillars.guiItem3": "Reads real textures directly from your local game jar",
    "pillars.pyTitle": "cantera-py & MCP Server",
    "pillars.pyDesc":
      "High-throughput Python API (cantera-mc) backed by cantera-world. Build with whole-shape primitives, numpy terrain/noise, rotated templates, and an autonomous agent loop.",
    "pillars.pyItem1": "2000×2000 terrain (259M blocks) in 29.5 MB under 1s",
    "pillars.pyItem2": "Headless render(), check(), describe(), fingerprint()",
    "pillars.pyItem3": "Built-in stdio MCP server (python -m cantera.mcp)",
    "showcase.kicker": "TECHNICAL DEPTH",
    "showcase.title": "Built for scale, precision, and verification.",
    "showcase.tabMesh": "Mesh → Schematic",
    "showcase.tabMeshSub": "CLI options & custom palettes",
    "showcase.tabTerrain": "Sparse World & Terrain",
    "showcase.tabTerrainSub": "16³ sections + numpy noise",
    "showcase.tabAgent": "Agent Verification Loop",
    "showcase.tabAgentSub": "build → render → check → fix",
    "showcase.meshNote":
      "Only block IDs and measured color values are stored in the repository; no Mojang assets are distributed. Supports .schem (WorldEdit) and .litematic (Litematica).",
    "showcase.terrainNote":
      "World stores blocks sparsely in 16³ paletted sections—empty space costs zero memory and solid sections cost a few bytes. Templates rotate block states automatically on paste.",
    "showcase.agentNote":
      "Includes cantera.guide() and the skills/cantera-build skill so AI agents can build, render views, inspect check() issues, and fix builds autonomously.",
    "specs.l1": "STORAGE MODEL",
    "specs.d1": "Empty air costs nothing; solid sections compress to a few bytes.",
    "specs.l2": "GAME ASSETS",
    "specs.v2": "Zero Mojang Files",
    "specs.d2": "Reads textures and block states from your local client jar.",
    "specs.l3": "COMPATIBILITY",
    "specs.d3": "Exports .schem (WorldEdit), .litematic (Litematica), and Anvil.",
    "specs.l4": "LICENSE",
    "specs.d4": "Dual-licensed open source written in Rust 2021.",
    "footer.note": "Open-source Minecraft Java 1.20+ builder in Rust & Python."
  },
  es: {
    "nav.home": "Inicio",
    "nav.pillars": "Flujos",
    "nav.showcase": "Motor",
    "nav.specs": "Exportar mundos",
    "nav.guides": "Guías",
    "nav.about": "Acerca de",
    "nav.worlds": "Exportar mundos",
    "nav.formats": "Formatos",
    "nav.python": "Python y MCP",
    "nav.quickstart": "Empezar",
    "nav.playground": "Playground",
    "nav.cli": "Referencia CLI",
    "nav.editor": "Editor de escritorio",
    "nav.faq": "Preguntas",
    "nav.github": "GitHub",
    "footer.product": "PRODUCTO",
    "footer.learn": "APRENDER",
    "footer.project": "PROYECTO",
    "explore.kicker": "EMPIEZA AQUÍ",
    "explore.title": "Elige una página y ponte a construir.",
    "explore.subtitle": "De tu primera conversión a la lista completa de opciones: cada página es corta y práctica.",
    "pages.learnMore": "Explorar este flujo ↗",
    "nav.releases": "Descargas",
    "hero.eyebrow": "RUST · MINECRAFT JAVA 1.20+ · MIT / APACHE-2.0",
    "hero.title": "Talla modelos 3D y código en mundos de Minecraft.",
    "hero.lead":
      "Convierte mallas glTF/GLB, OBJ y STL —o genera estructuras procedurales masivas desde Python y agentes de IA— y exporta directo a .schem, .litematic o Anvil.",
    "hero.ctaPrimary": "Descargar Releases",
    "hero.ctaSecondary": "Ver en GitHub",
    "common.copy": "Copiar",
    "common.copied": "Copiado",
    "preview.cliNote":
      "Calcula stacks de 64 automáticamente para survival. Nunca sobrescribe sin --force.",
    "preview.guiNote":
      "Vista 3D con wgpu, pincel de hasta 17×17×17, espejo X/Y/Z y texturas reales de tu jar local.",
    "preview.pyNote":
      "Secciones dispersas de 16³ en Rust. Libera el GIL y se ejecuta en paralelo.",
    "pillars.kicker": "TRES PUNTOS DE ENTRADA",
    "pillars.title": "Un motor, tres formas de construir.",
    "pillars.subtitle":
      "Ya sea que partas de una malla 3D, esculpas de forma interactiva o programes paisajes enteros con un agente de IA, todo comparte el mismo núcleo en Rust.",
    "pillars.cliTitle": "Conversor CLI ultrarrápido",
    "pillars.cliDesc":
      "Convierte modelos glTF/GLB, OBJ (con .mtl y texturas) y STL a .schem o .litematic. Controla altura, escala, relleno hueco o sólido y paletas desde la terminal.",
    "pillars.cliItem1": "Paletas integradas: survival, concrete, terracotta, wool",
    "pillars.cliItem2": "Paletas .txt propias y tablas desde tu resource pack",
    "pillars.cliItem3": "Compatible con cualquier versión de Minecraft Java (1.20+)",
    "pillars.guiTitle": "Editor 3D cantera-gui",
    "pillars.guiDesc":
      "Inspecciona y edita construcciones en tiempo real antes de exportar. Abre modelos 3D, archivos .schem/.litematic o proyectos .cantera en un visor GPU con wgpu.",
    "pillars.guiItem1": "Herramientas Place, Remove, Paint, Eyedropper y Box Select",
    "pillars.guiItem2": "Pinceles de hasta 17×17×17, espejo X/Y/Z y deshacer/rehacer",
    "pillars.guiItem3": "Lee las texturas reales directamente desde tu cliente local",
    "pillars.pyTitle": "cantera-py y Servidor MCP",
    "pillars.pyDesc":
      "API de Python de alto rendimiento (cantera-mc) sobre cantera-world. Construye con primitivas geométricas, terreno/ruido con numpy, plantillas rotadas y bucle autónomo para agentes.",
    "pillars.pyItem1": "Terreno de 2000×2000 (259M bloques) en 29.5 MB en <1s",
    "pillars.pyItem2": "render() sin pantalla, check(), describe() y fingerprint()",
    "pillars.pyItem3": "Servidor MCP stdio integrado (python -m cantera.mcp)",
    "showcase.kicker": "PROFUNDIDAD TÉCNICA",
    "showcase.title": "Diseñado para escala, precisión y verificación.",
    "showcase.tabMesh": "Malla → Schematic",
    "showcase.tabMeshSub": "Opciones CLI y paletas propias",
    "showcase.tabTerrain": "Mundo Disperso y Terreno",
    "showcase.tabTerrainSub": "Secciones 16³ + ruido numpy",
    "showcase.tabAgent": "Bucle de Verificación IA",
    "showcase.tabAgentSub": "build → render → check → fix",
    "showcase.meshNote":
      "El repositorio solo guarda IDs de bloques y colores medidos; no incluye archivos de Mojang. Exporta a .schem (WorldEdit) y .litematic (Litematica).",
    "showcase.terrainNote":
      "World almacena bloques de forma dispersa en secciones de 16³ con paleta: el espacio vacío no ocupa memoria y las secciones sólidas solo unos bytes.",
    "showcase.agentNote":
      "Incluye cantera.guide() y la skill skills/cantera-build para que los agentes construyan, rendericen vistas, detecten errores con check() y los corrijan solos.",
    "specs.l1": "ALMACENAMIENTO",
    "specs.d1": "El aire vacío no cuesta nada; las secciones sólidas ocupan pocos bytes.",
    "specs.l2": "ASSETS DEL JUEGO",
    "specs.v2": "Sin archivos de Mojang",
    "specs.d2": "Lee texturas y estados de bloque directamente de tu jar local.",
    "specs.l3": "COMPATIBILIDAD",
    "specs.d3": "Exporta a .schem (WorldEdit), .litematic (Litematica) y Anvil.",
    "specs.l4": "LICENCIA",
    "specs.d4": "Código abierto con doble licencia escrito en Rust 2021.",
    "footer.note": "Constructor open-source para Minecraft Java 1.20+ en Rust y Python."
  }
};

let currentLang = localStorage.getItem("cantera-lang") || "en";

function applyLanguage(lang) {
  currentLang = TRANSLATIONS[lang] ? lang : "en";
  localStorage.setItem("cantera-lang", currentLang);
  document.documentElement.lang = currentLang;

  const dict = TRANSLATIONS[currentLang];
  const navKeys = {
    "./index.html": "nav.home",
    "#top": "nav.home",
    "./workflows.html": "nav.pillars",
    "./engine.html": "nav.showcase",
    "./guides.html": "nav.guides",
    "./worlds.html": "nav.worlds",
    "./about.html": "nav.about",
    "./formats.html": "nav.formats",
    "./python.html": "nav.python",
    "./quickstart.html": "nav.quickstart",
    "./playground.html": "nav.playground",
    "./cli.html": "nav.cli",
    "./editor.html": "nav.editor",
    "./faq.html": "nav.faq"
  };
  document.querySelectorAll(".main-nav a, .footer-links a").forEach((link) => {
    const key = navKeys[link.getAttribute("href")];
    if (key && dict[key]) link.textContent = dict[key];
  });
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (dict[key]) {
      el.textContent = dict[key];
    }
  });

  document.querySelectorAll(".lang-btn").forEach((btn) => {
    btn.classList.toggle("is-active", btn.getAttribute("data-lang") === currentLang);
  });
  document.querySelectorAll(".locale-en, .locale-es").forEach((el) => {
    el.hidden = !el.classList.contains(`locale-${currentLang}`);
  });
}

// Language switcher
document.querySelectorAll(".lang-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    applyLanguage(btn.getAttribute("data-lang"));
  });
});

// Hero preview tabs
document.querySelectorAll("[data-preview]").forEach((tab) => {
  tab.addEventListener("click", () => {
    const target = tab.getAttribute("data-preview");
    document.querySelectorAll("[data-preview]").forEach((t) => {
      const active = t === tab;
      t.classList.toggle("is-active", active);
      t.setAttribute("aria-selected", String(active));
    });
    document.querySelectorAll("[data-preview-panel]").forEach((panel) => {
      panel.classList.toggle("is-active", panel.getAttribute("data-preview-panel") === target);
    });
  });
});

// Architecture showcase tabs
document.querySelectorAll("[data-tab]").forEach((tab) => {
  tab.addEventListener("click", () => {
    const target = tab.getAttribute("data-tab");
    document.querySelectorAll("[data-tab]").forEach((t) => {
      const active = t === tab;
      t.classList.toggle("is-active", active);
      t.setAttribute("aria-selected", String(active));
    });
    document.querySelectorAll("[data-pane]").forEach((pane) => {
      pane.classList.toggle("is-active", pane.getAttribute("data-pane") === target);
    });
  });
});

// Copy helpers
async function copyText(text, labelEl, containerEl) {
  try {
    await navigator.clipboard.writeText(text);
    const copiedText = TRANSLATIONS[currentLang]["common.copied"];
    const copyTextLabel = TRANSLATIONS[currentLang]["common.copy"];
    labelEl.textContent = copiedText;
    if (containerEl) containerEl.classList.add("is-copied");
    setTimeout(() => {
      labelEl.textContent = copyTextLabel;
      if (containerEl) containerEl.classList.remove("is-copied");
    }, 1500);
  } catch {
    // Clipboard unavailable
  }
}

document.querySelectorAll(".copy-chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    const text = chip.getAttribute("data-copy");
    const state = chip.querySelector(".copy-state");
    if (text && state) copyText(text, state, chip);
  });
});

document.querySelectorAll("[data-copy-target]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const targetId = btn.getAttribute("data-copy-target");
    const targetEl = document.getElementById(targetId);
    if (targetEl) copyText(targetEl.textContent.trim(), btn, null);
  });
});

// Copy button on every code block
document.querySelectorAll("pre.detail-code").forEach((pre) => {
  const wrap = document.createElement("div");
  wrap.className = "code-wrap";
  pre.parentNode.insertBefore(wrap, pre);
  wrap.appendChild(pre);
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "code-copy";
  btn.setAttribute("data-i18n", "common.copy");
  btn.addEventListener("click", () => copyText(pre.textContent.trim(), btn, btn));
  wrap.appendChild(btn);
});

// Header shadow + reading progress
const header = document.querySelector(".site-header");
const progress = document.querySelector(".detail-main") && header ? document.createElement("span") : null;
if (progress) {
  progress.className = "scroll-progress";
  header.appendChild(progress);
}
function onScroll() {
  if (header) header.classList.toggle("is-scrolled", window.scrollY > 8);
  if (progress) {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    progress.style.setProperty("--progress", max > 0 ? Math.min(window.scrollY / max, 1) : 0);
  }
}
window.addEventListener("scroll", onScroll, { passive: true });
onScroll();

// Reveal sections as they scroll into view
if ("IntersectionObserver" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
  document.documentElement.classList.add("js");
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-visible");
      observer.unobserve(entry.target);
    });
  }, { rootMargin: "0px 0px -8% 0px" });
  document.querySelectorAll(".detail-section, .detail-next, .guide-card, .export-cards article, .key-grid div, .faq-item, .pillar-card, .spec-item").forEach((el) => {
    const siblings = Array.from(el.parentNode.children).filter((c) => c.tagName === el.tagName);
    el.style.setProperty("--rv-delay", `${Math.min(siblings.indexOf(el), 4) * 70}ms`);
    el.classList.add("rv");
    observer.observe(el);
  });
}

applyLanguage(currentLang);
