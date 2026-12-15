# Playground 3D Viewer Implementation Plan

> **Revisión:** el visor es solo para construcciones pequeñas. Por encima de `SHELL_CAP = 20_000` bloques expuestos no se dibuja nada y se avisa (`too_large`); no hay muestreo ni `truncated`. Implementado; ver el spec.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the three PNG renders in the playground with an interactive Three.js viewer where the user orbits, zooms and points at up to 5 blocks to tell the agent what to fix.

**Architecture:** `runner.py` writes the exposed-block shell (`shell.json`) next to a single `iso.png`; `/chat` returns it as `"shell"`. A no-build ES module `viewer.js` draws one `InstancedMesh` per palette entry with OrbitControls and a Raycaster; `playground.js` owns the selection chips and appends a `Bloques señalados: …` line to the outgoing message.

**Tech Stack:** Python 3.11 / FastAPI / pytest (backend), Three.js `0.160.0` + `OrbitControls` from jsdelivr via import map (frontend), plain HTML/CSS/JS.

**Spec:** `docs/superpowers/specs/2026-12-14-playground-viewer-design.md` (continues `2026-12-14-playground-design.md`)

## Global Constraints

- Frontend stays plain HTML/CSS/JS, no build step; style from `styles.css`.
- Three.js version pinned to `0.160.0`, loaded from jsdelivr with an import map.
- Shell cap: **60.000** blocks; above it, deterministic uniform sampling, `truncated: true`, `total` = real count.
- Shell JSON: `{"palette": ["stone_bricks", …], "blocks": [[x,y,z,i], …], "total": N, "truncated": false}`; world coordinates; palette names without `minecraft:` and without block states.
- Only `iso.png` is rendered/served; `side.png` and `top.png` are removed from `VIEWS`, `FILE_NAMES` and the served files.
- `/chat` keeps `renders: {"iso": url}` and adds `"shell"` (backend deploys first, frontend tolerates absent `side`/`top`).
- `GZipMiddleware` on the API.
- Max 5 selected blocks; selection line is `Bloques señalados: ladder (5,4,1), torch (5,14,5)`; the whole message still obeys the 2.000-char limit.
- Fixed notice under the viewer: stairs, slabs and doors are shown as colored cubes.
- No WebGL or missing `shell` or CDN failure → show the PNG; chips unavailable.
- Out of scope: real stair/slab/door shapes, Mojang textures, editing blocks, share links, WebGL CI tests.
- Commit after each task on `main`; do not push.

## Review Focus

- Truncated shell (>60.000 exposed blocks): visible "mostrando una muestra de N de M bloques", chips only on drawn blocks, sampling deterministic across runs.
- Old server (no `shell` in response): page shows the PNG instead of crashing.
- Message of 1.990 chars plus 5 chips: client trims/blocks before the server's 422 instead of failing silently.
- Clicking empty space, a 6th block, or an already-selected block (toggle off): no error, no duplicate chip.
- Edit turn in the same session keeps the camera; first build / new session reframes it.
- Block names with unusual states (`oak_stairs[facing=north]`, `minecraft:` prefix) collapse to one palette entry.

## File Structure

```
playground-api/app/runner.py     + shell_data(w) ; single iso render ; writes shell.json
playground-api/app/sandbox.py    FILE_NAMES = iso.png + exports ; BuildResult.shell
playground-api/app/main.py       GZip, RENDERS={"iso"}, "shell" in /chat
playground-api/tests/            test_run_build.py, test_api.py, new test_shell.py
viewer.js                        NEW  createViewer(canvas, onPick) -> {load,setSelection,dispose}
playground.html                  canvas + chips + notice replace tabs/img; import map
playground.js                    viewer wiring, chips, selection text, PNG fallback
styles.css                       .pg-viewer, .pg-picks, .pg-pick, .pg-note
```

---

### Task 1: Shell in the runner

**Files:**
- Modify: `playground-api/app/runner.py`
- Create: `playground-api/tests/test_shell.py`

**Interfaces:**
- Produces: `shell_data(w, cap: int = SHELL_CAP) -> dict` in `runner.py` returning the shell JSON above; `SHELL_CAP = 60_000`; `runner.main` writes `out_dir/shell.json` and renders only `iso`.

- [ ] **Step 1: Spike `w.exposed()`.** `cantera` is not installed in this checkout; install it the way the `Dockerfile` does, then in a REPL check what `w.exposed()` yields (item shape: coordinates and block name/state) on `w.box((0,0,0),(2,2,2),"stone")`. Write the finding as a one-line comment above `shell_data`. If it yields no block name, derive it from the world's per-position lookup instead.
- [ ] **Step 2: Write failing tests in `test_shell.py`** (import `shell_data` from `app.runner` via `sys.path`/conftest as `test_run_build.py` does for the runner, or run through `run_build` — follow whichever that file uses):
  - `test_hollow_box_shell_excludes_interior`: 5×5×5 hollow `stone_bricks` box → `len(blocks) == 98` (125 − 27 interior) and `total == 98`, `truncated is False`.
  - `test_world_coordinates`: box at `(10,20,30)`–`(12,22,32)` → every `[x,y,z,i]` has `10<=x<=12`, `20<=y<=22`, `30<=z<=32`.
  - `test_palette_has_no_prefix_or_state`: place `oak_stairs[facing=north]` and `minecraft:stone` → palette == `["oak_stairs", "stone"]` (any order), every `i` is a valid index.
  - `test_cap_samples_deterministically`: `shell_data(w, cap=50)` on the 98-block shell → `len(blocks)==50`, `truncated is True`, `total==98`, and two calls return equal `blocks`.
- [ ] **Step 3: Run** `cd playground-api && pytest tests/test_shell.py -v` → FAIL (`shell_data` undefined).
- [ ] **Step 4: Implement `shell_data`** in `runner.py`. Reuse the name normalisation already in `grouped_materials` (extract a small `base_name(name) -> str` helper and use it in both). Sampling: keep every k-th block of the coordinate-sorted list with `k = ceil(total/cap)`, then trim to `cap`.
- [ ] **Step 5: Wire `main()`**: `VIEWS = ("iso",)`; write `shell.json` via `json.dumps(shell_data(w))`.
- [ ] **Step 6: Run** `pytest tests/test_shell.py -v` → PASS.
- [ ] **Step 7: Commit** `feat(playground-api): expose the build shell as shell.json`

### Task 2: Sandbox, `/chat` and gzip

**Files:**
- Modify: `playground-api/app/sandbox.py` (`FILE_NAMES`, `BuildResult`, `run_build`), `playground-api/app/main.py`, `playground-api/tests/test_run_build.py`, `playground-api/tests/test_api.py`

**Interfaces:**
- Consumes: `shell.json` from Task 1.
- Produces: `BuildResult.shell: dict`; `/chat` JSON gains `"shell"`; `renders == {"iso": "/files/<sid>/iso.png"}`.

- [ ] **Step 1: Update tests first.**
  - `test_run_build.py`: `FILES = {"iso.png", "build.schem", "build.litematic", "build.py"}`; new `test_build_result_has_shell`: for `TOWER`, `r.shell["total"] == len(r.shell["blocks"])`, `r.shell["truncated"] is False`, `"stone_bricks" in r.shell["palette"]`.
  - `test_api.py` happy path: `set(d["renders"]) == {"iso"}`; `d["shell"]["total"] > 0` and `d["shell"]["palette"] == ["stone"]`; new `test_side_and_top_are_gone`: `c.get(f"/files/{sid}/side.png").status_code == 404`; new `test_chat_response_is_gzipped`: `chat(c, headers={"Accept-Encoding": "gzip"})` response has `content-encoding: gzip` (the happy-path shell is tiny, so build GZip with `minimum_size=500` and use a fake whose build is large enough, e.g. a 20×20×20 `hollow` box; otherwise assert on middleware presence via `app.user_middleware`).
- [ ] **Step 2: Run** `pytest -q` → the updated tests FAIL.
- [ ] **Step 3: Implement.** `FILE_NAMES = ("iso.png", "build.schem", "build.litematic", "build.py")`; `run_build` reads `shell.json` from `work` into `BuildResult.shell` (it is not a published file, so it is not moved to `out_dir`); `RENDERS = {"iso": "iso.png"}` in `main.py`; add `"shell": b.shell` to the `/chat` payload; `app.add_middleware(GZipMiddleware, minimum_size=500)`.
- [ ] **Step 4: Run** `pytest -q` → all PASS.
- [ ] **Step 5: Commit** `feat(playground-api): return the shell from /chat, one PNG, gzip`

### Task 3: Read-only viewer

**Files:**
- Create: `viewer.js`
- Modify: `playground.html`, `styles.css`, `playground.js`

**Interfaces:**
- Produces (`viewer.js`, ES module): `export function createViewer(canvas: HTMLCanvasElement, onPick: (block: {name: string, x: number, y: number, z: number} | null) => void): { load(shell: object, keepCamera: boolean): void, setSelection(blocks: Array<{x,y,z}>): void, dispose(): void }`. `onPick` receives `null` for a click on empty space. `createViewer` throws if WebGL is unavailable.

- [ ] **Step 1: `viewer.js` — scene.** Import `three` and `three/addons/controls/OrbitControls.js` through the import map declared in `playground.html` (jsdelivr, `three@0.160.0`). Floor `GridHelper`, hemisphere + directional light, `OrbitControls` with damping. Render on demand (on control change and after `load`) rather than a permanent loop, to spare phones.
- [ ] **Step 2: `viewer.js` — `load`.** One `BoxGeometry(1,1,1)` `InstancedMesh` per palette entry; set matrix per block at `(x+.5, y+.5, z+.5)`. `colorFor(name)`: keyword table (`stone`, `planks`, `log`, `wool`, `glass`, `water`, `grass`, `dirt`, `sand`, `brick`, `leaves`, `torch`, `ladder`, … extend to taste) with a hash-of-name HSL fallback. Dispose the previous meshes on every `load`. Frame camera to the shell bounding box unless `keepCamera`.
- [ ] **Step 3: `playground.html`.** Replace `.pg-tabs` and `<img id="pg-render">` with `<div class="pg-viewer"><canvas id="pg-canvas"></canvas></div>`, an `<img id="pg-render">` kept hidden as the fallback, the stairs/slabs/doors notice (`locale-en`/`locale-es` pair, class `pg-note`), and a hidden `<p id="pg-truncated">`. Add the import map. Load `playground.js` as before (it dynamically `import("./viewer.js")` inside try/catch so a CDN failure falls back).
- [ ] **Step 4: `playground.js`.** In `showBuild(d)`: if `d.shell` and the dynamic import succeeded and `createViewer` didn't throw → show canvas, `viewer.load(d.shell, keepCamera)` where `keepCamera = sessionIdUnchangedAndViewerAlreadyLoaded`; otherwise set `#pg-render` src to `API + d.renders.iso + stamp` and show it. Remove `showView`, `renders` and the tab listeners. Show `#pg-truncated` text "mostrando una muestra de N de M bloques" when `d.shell.truncated`.
- [ ] **Step 5: `styles.css`.** `.pg-viewer` (aspect-ratio 4/3, same border/background as `.pg-render`, canvas fills it), `.pg-note`; delete `.pg-tabs` rules.
- [ ] **Step 6: Manual verification.** Serve the static site locally (`python -m http.server` in repo root) against a local API with the fake agent: build a small and a large structure; drag orbits, wheel zooms, a second message keeps the camera, a new session reframes. Force the fallback by blocking `cdn.jsdelivr.net` in devtools and by disabling WebGL (`chrome://flags`) → PNG shows, no console errors beyond the logged failure. Measure frame time with the largest shell (≈60.000 instances) on a laptop; if orbiting drops below ~30 fps, lower `SHELL_CAP` in `runner.py` (and the Global Constraint).
- [ ] **Step 7: Commit** `feat(playground): interactive Three.js viewer with PNG fallback`

### Task 4: Pointing at blocks

**Files:**
- Modify: `viewer.js`, `playground.js`, `playground.html`, `styles.css`

**Interfaces:**
- Consumes: `createViewer` from Task 3.
- Produces (`playground.js`, internal): `picks: Array<{name,x,y,z}>` (max `MAX_PICKS = 5`), `togglePick(block)`, `renderPicks()`, `pickLine(): string` returning `""` or `Bloques señalados: ladder (5,4,1), …`.

- [ ] **Step 1: `viewer.js` — picking.** Distinguish click from drag (pointer moved < 4 px between down and up). `Raycaster` over the instanced meshes; map `instanceId` → `[x,y,z,i]` → `{name: palette[i], x, y, z}`; miss → `onPick(null)`. `setSelection(blocks)` draws one `EdgesGeometry` outline per block in the site accent color (read `--accent` via `getComputedStyle`).
- [ ] **Step 2: `playground.js` — chips.** Add `<div class="pg-picks" id="pg-picks">` above the textarea in `playground.html`. `togglePick`: `null` → ignore; already picked → remove; else if `picks.length === MAX_PICKS` → ignore; else append. Each chip shows `name (x,y,z)`, click removes it; after any change call `viewer.setSelection(picks)` and `renderPicks()`. Chips hidden when WebGL fallback is active.
- [ ] **Step 3: Message composition.** In `sendMessage`, the payload text is `text + "\n" + pickLine()` when picks exist; if that exceeds 2.000 chars, trim the user's `text` part so the total fits (never drop the chips line). The chat bubble shows the full composed text. Clear `picks` (and the outline) when the response arrives (success or failure → only on success).
- [ ] **Step 4: Manual verification** with the fake agent and then the real model: one click → chip + outline; five chips; sixth click ignored; click on empty space ignored; clicking a picked block or its chip removes it; sent message contains the exact `Bloques señalados: …` line; chips clear on reply; a 1.990-char message with 5 chips is trimmed and accepted (200, not 422); with a truncated shell only drawn blocks are pickable.
- [ ] **Step 5: Commit** `feat(playground): point at blocks and send them with the message`

### Task 5: Deploy and smoke test

**Files:**
- Modify: `playground-api/README.md` (note the single render + shell), `playground.js`/`playground.html` cache-bust `?v=` hashes if the repo's convention requires (check how `app.js?v=` is produced).

- [ ] **Step 1:** `cd playground-api && pytest -q` → all PASS on `main`.
- [ ] **Step 2: Ask the user before pushing** (CLAUDE.md: no push unless asked). When approved: push so Render deploys the backend first; `curl https://cantera-playground.onrender.com/health` → `{"ok":true}`.
- [ ] **Step 3:** Once the API is live, let Cloudflare Pages publish the frontend; open `playground.html` in production with a small build and a large build (e.g. a castle) and repeat the Task 4 manual checklist, plus verify `Content-Encoding: gzip` on the `/chat` response in devtools.
- [ ] **Step 4: Commit** docs changes `docs: playground viewer notes`.

---

## Self-review notes

- Spec coverage: server shell/cap/gzip/single PNG (T1–2); viewer, colors, camera, fallback, truncation notice (T3); raycast, chips, message line, 2.000-char limit (T4); rollout order and smoke tests (T5). Spec performance risk is the measurement in T3 step 6.
- Open item: `w.exposed()` return shape was not verifiable here (cantera isn't installed in this checkout); T1 step 1 settles it before any code depends on it.
