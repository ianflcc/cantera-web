# Playground: formas reales y texturas propias — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** El visor 3D dibuja escaleras y losas con su forma real, y el visitante puede cargar su propio resource pack o `client.jar` sin que nada salga de su navegador.

**Architecture:** `runner.py` escribe en la paleta del `shell` la clave `nombre[estados]` solo para escaleras y losas. `shapes.js` (módulo puro) convierte una clave en cajas 0..1; `viewer.js` las vuelve geometría con UV por cara. `packs.js` deriva bloques→caras desde nombres de archivo y arma un atlas desde un zip/jar con `fflate`; `viewer.setPack` intercambia el atlas.

**Tech Stack:** Python/pytest (backend), Three.js 0.160.0 por import map, módulos ES sin build, `node --test`, `fflate@0.8.2` (jsdelivr), IndexedDB.

**Spec:** `docs/superpowers/specs/2026-12-14-playground-shapes-and-packs-design.md`

## Global Constraints

- Ningún asset de Mojang entra al repo ni al sitio; el archivo del visitante se procesa solo en el navegador.
- Solo `_stairs` y `_slab` llevan estados en la paleta; el resto sigue con nombre simple. `waterlogged` se descarta.
- Defaults: escalera `facing=north, half=bottom, shape=straight`; losa `type=bottom`. Forma canónica: `nombre[facing=..,half=..,shape=..]` (escalera, en ese orden) o `nombre[type=..]`.
- Tope de 20.000 bloques expuestos (`SHELL_CAP`) y `too_large` sin cambios.
- Archivo del visitante: máximo 60 MB; solo `assets/minecraft/textures/block/*.png`; no `textures/blocks/` (≤1.12).
- `fflate` fijo en `0.8.2`. Cache-busting `?v=` (sha1 de 8 hex del archivo normalizado a LF) se actualiza en `playground.html`/`playground.js` al cambiar `playground.js`, `viewer.js`, `styles.css`.
- Los chips y el texto al agente usan el nombre base (`oak_stairs (x,y,z)`), nunca la clave con estados.
- Mensajes de UI en es/en como el resto de `playground.js`. Commit tras cada tarea; no hacer push ni deploy sin que ian lo pida.

## Review Focus

- Servidor viejo (paleta sin estados): todo sigue como cubos, sin error → test en Task 3.
- Clave con `shape` o `facing` inválido: cubo completo del material → test en Task 2.
- Zip válido pero sin `textures/block/` y archivo no-zip: mensaje claro, se conserva el pack anterior → Task 5.
- Archivo >60 MB: se rechaza antes de descomprimir → Task 5.
- IndexedDB no disponible (modo privado): funciona en la sesión sin romper → Task 5.

---

### Task 1: Estados en la paleta del servidor

**Files:**
- Modify: `playground-api/app/runner.py` (`shell_data`, nueva `palette_key`)
- Test: `playground-api/tests/test_shell.py`

**Interfaces:**
- Produces: `palette_key(block) -> str` en `runner.py`. Para `_stairs`/`_slab` devuelve la clave canónica con defaults; para el resto `base_name(str(block))`. `shell_data` usa `palette_key(w.get(...))`.

- [ ] **Step 1: Tests** (en `test_shell.py`, reemplazando `test_palette_has_no_prefix_or_state`): `test_stairs_key_is_canonical_with_defaults` (`oak_stairs[shape=inner_left,facing=east]` → `oak_stairs[facing=east,half=bottom,shape=inner_left]`; `oak_stairs` sin estados → `oak_stairs[facing=north,half=bottom,shape=straight]`), `test_slab_key` (`stone_slab[type=top]` y `stone_slab` → `stone_slab[type=bottom]`), `test_waterlogged_dropped`, `test_other_blocks_have_plain_names` (`minecraft:stone` → `stone`, `oak_door[facing=north]` → `oak_door`), `test_same_stairs_share_one_palette_entry`.
- [ ] **Step 2:** desde `playground-api/`, `python -m pytest tests/test_shell.py -q` (venv del scratchpad con `cantera_mc.pth`) → FALLA.
- [ ] **Step 3: Implementar** `palette_key(block) -> str` con `block.name` y `block.properties` (Block de cantera; los estados omitidos no vienen rellenos). Constantes `DEFAULT_STATES = {"_stairs": (("facing","north"),("half","bottom"),("shape","straight")), "_slab": (("type","bottom"),)}`.
- [ ] **Step 4:** pytest completo (`tests/`) → todo en verde (74 + nuevos).
- [ ] **Step 5: Commit** `feat(playground): stairs and slabs keep their states in the shell palette`

### Task 2: `shapes.js` — claves a cajas

**Files:**
- Create: `shapes.js`, `tests/shapes.test.mjs`
- Test: `node --test tests/shapes.test.mjs`

**Interfaces:**
- Produces: `export function parseKey(key) -> {name, states}` y `export function shapeBoxes(key) -> Box[] | null` con `Box = {min:[x,y,z], max:[x,y,z]}` en 0..1; `null` = cubo completo.

- [ ] **Step 1: Tests** (nombres exactos): `slab bottom/top/double`, `slab sin estados → bottom`, `stairs straight facing north bottom → [y 0..0.5 entero, y 0.5..1 con z 0..0.5]`, un test por cada `facing` (la mitad alta cae en el lado `facing`: north→z 0..0.5, south→z 0.5..1, east→x 0.5..1, west→x 0..0.5), `half=top` invierte las alturas, `outer_left/outer_right` (un cuarto), `inner_left/inner_right` (mitad de atrás + cuarto delantero), `shape inválido → null`, `facing inválido → null`, `nombre sin estados (stone) → null`. Izquierda/derecha se miran en el sentido del `facing` (north: izquierda=oeste, x 0..0.5).
- [ ] **Step 2:** correr → FALLA (módulo no existe).
- [ ] **Step 3: Implementar** `shapes.js` según el spec (base de media altura + nivel alto por cuartos de celda). Sin dependencias de three.
- [ ] **Step 4:** correr → PASA.
- [ ] **Step 5: Commit** `feat(playground): shapes.js turns stair and slab states into boxes`

### Task 3: Geometría con UV por caja en `viewer.js`

**Files:**
- Modify: `viewer.js` (`texturedBox` → `shapeGeometry(atlas, faces, boxes)`; `load`; `onPick`)
- Modify: `playground.js` (solo cache-bust `?v=` del import de `viewer.js`)

**Interfaces:**
- Consumes: `shapeBoxes`, `parseKey` de `shapes.js`.
- Produces: `shapeGeometry(atlas|null, faces|null, boxes) -> THREE.BufferGeometry`: una `BoxGeometry` por caja, escalada/trasladada dentro de la celda centrada en 0; cada cara recibe UV con la porción del tile que le corresponde por su posición en la celda (un escalón no estira el tile). `load` busca textura con `atlasFaces(atlas, parseKey(key).name)` y usa `shapeBoxes(key)`. `onPick` entrega `name = parseKey(shell.palette[i]).name`.

- [ ] **Step 1:** implementar. Mantener `colorFor(name)` con el nombre base. Entradas con `shapeBoxes → null` siguen usando la geometría de cubo compartida (`box`), que `clearMeshes` no libera.
- [ ] **Step 2: Verificación manual** (servidor `dev.py` en 8791 con una construcción de las 8 orientaciones de escalera, medias losas arriba/abajo y `inner/outer` lado a lado; compararla con `iso.png` de cantera de la misma construcción vía el endpoint): las esquinas izquierda/derecha coinciden. Si no, invertir en un solo sitio dentro de `shapes.js` y ajustar los tests de Task 2.
- [ ] **Step 3:** recalcular `?v=` del import de `viewer.js` en `playground.js` y, por haber cambiado `playground.js`, el de `playground.html`.
- [ ] **Step 4: Commit** `feat(playground): real stair and slab geometry in the viewer`

### Task 4: `packs.js` — derivar bloques y armar el atlas

**Files:**
- Create: `packs.js`, `tests/packs.test.mjs`, `tests/fixtures/derive_blocks.json`, `playground-api/tests/test_derive_blocks.py`
- Modify: `playground.html` (fflate no se importa aquí; `packs.js` hace import dinámico de `https://cdn.jsdelivr.net/npm/fflate@0.8.2/esm/browser.js`)

**Interfaces:**
- Produces: `export function deriveBlocks(stems: Set<string>) -> {[name]: [top, side, bottom]}` y `export async function buildAtlas(bytes: ArrayBuffer) -> {texture: THREE.CanvasTexture, atlas: {tile, cols, rows, blocks}}`; ambas lanzan `PackError` con `code` en `"not-zip" | "no-block-textures" | "too-big"` (`buildAtlas` rechaza `byteLength > 60*1024*1024`).
- Fixture: `{"stems": [...], "blocks": {name: [top, side, bottom]}}` generado desde `tools/build_atlas.derive_blocks` para una lista fija (mínimo: `stone`, `oak_log`, `oak_log_top`, `grass_block_top`, `grass_block_side`, `dirt`, `oak_door_bottom`, `oak_planks`, `red_stained_glass`, `bookshelf`, `crafting_table_top`, `crafting_table_side`, `lava_still`, `water_still`, `kelp_plant`, `stone_bricks`).

- [ ] **Step 1:** generar el fixture con Python; test `test_derive_blocks.py` (importa `tools/build_atlas.py` con `importlib`, `pytest.importorskip("PIL")`) comprueba que `derive_blocks(set(stems))` == `blocks` del fixture.
- [ ] **Step 2:** `tests/packs.test.mjs`: `deriveBlocks` sobre el fixture coincide; `buildAtlas` con bytes que no son zip lanza `not-zip`; zip sin `textures/block/` lanza `no-block-textures`; >60 MB lanza `too-big` sin descomprimir. Correr → FALLA.
- [ ] **Step 3: Implementar** `deriveBlocks` portando `derive_blocks` + `OVERRIDES`, `SKIP`, `WOODS`, `FACE_SUFFIX` de `tools/build_atlas.py`; `buildAtlas` descomprime solo `assets/minecraft/textures/block/*.png` (filtro de `fflate.unzipSync`), dibuja tiles de 16 px al canvas (primer cuadro de tiras animadas, `NearestFilter`), aplica los teñidos (pasto, hojas, agua) con los mismos colores y la luminancia media del Python.
- [ ] **Step 4:** `node --test tests/` y pytest → verde.
- [ ] **Step 5: Commit** `feat(playground): packs.js builds a texture atlas from a user resource pack`

### Task 5: "Usar mis texturas": viewer.setPack, botón, errores, IndexedDB

**Files:**
- Modify: `viewer.js` (`setPack`), `playground.js`, `playground.html`, `styles.css`

**Interfaces:**
- Consumes: `buildAtlas`, `PackError` de `packs.js`.
- Produces: `viewer.setPack(atlas | null)`: `null` vuelve al atlas por defecto (`loadAtlas`); reconstruye materiales con la última `shell` y conserva cámara. `playground.js`: botón `#pg-pack` + zona de arrastre, `#pg-pack-reset`, `#pg-pack-msg`, texto "Tu archivo no sale de tu navegador."; guardado en IndexedDB (`cantera-pack` / `pack`, valor `ArrayBuffer`), recuperado al iniciar el visor.

- [ ] **Step 1:** UI en `playground.html` (es/en) y estilos; el crédito de Pixel Perfection CE solo visible con el pack por defecto.
- [ ] **Step 2:** `playground.js`: elegir/arrastrar archivo → `buildAtlas` → `viewer.setPack`; errores `PackError` y fallo de CDN muestran mensaje y conservan el pack anterior; sin IndexedDB o fallo al guardar: se sigue sin recordar.
- [ ] **Step 3: Verificación manual** (Chrome, 8791): zip válido, `client.jar` real, archivo no-zip, zip sin texturas, >60 MB (archivo falso), volver al pack por defecto, recarga con pack recordado, modo sin IndexedDB (desactivando con `indexedDB = undefined` en consola).
- [ ] **Step 4:** actualizar `?v=`; `node --test tests/` + pytest verdes.
- [ ] **Step 5: Commit** `feat(playground): use-my-textures button with local resource packs`

### Task 6: Documentación y despliegue (solo cuando ian lo pida)

**Files:**
- Modify: `playground-api/README.md` (el `shell` ahora lleva estados en escaleras/losas), spec `Estado: aprobado/implementado`, aviso bajo el visor (`#pg-note`: ya no listar escaleras ni losas).

- [ ] **Step 1:** actualizar README, spec y `#pg-note` es/en; commit `docs: shapes and packs`.
- [ ] **Step 2 (con visto bueno de ian):** `git push` (Render redeploya el backend); esperar `/health`; luego deploy de Pages con wrangler desde copia limpia (excluyendo `playground-api/`, `docs/`, `tools/`, `tests/`, `render.yaml`, `.gitignore`, `.gitattributes`).
- [ ] **Step 3: Humo en producción:** construcción con escaleras en las ocho orientaciones, losas, carga de un `.jar` real, volver al pack por defecto.
