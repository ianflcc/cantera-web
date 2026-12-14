# Playground Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A `/playground` page where a visitor chats with an agent that builds Minecraft structures with cantera-mc, previews them in 3 renders and downloads `.schem`, `.litematic` and `.py`.

**Architecture:** The static site (Cloudflare Pages) calls a FastAPI service in `playground-api/`, deployed to a free Hugging Face Space (Docker). The agent asks Claude for a full Python script per turn, a locked-down subprocess runs it and writes renders, exports and stats, and the API returns them. Each chat session keeps its history and current script in memory.

**Tech Stack:** Python 3.11, FastAPI, `anthropic` SDK, `cantera-mc` (pip), pytest, plain HTML/CSS/JS (no build) for the page.

**Spec:** `docs/superpowers/specs/2026-12-14-playground-design.md`

## Global Constraints

- Frontend is plain HTML/CSS/JS, no build step, same visual style as the rest of cantera-web (`styles.css`).
- The Claude API key lives only in the Space secret `ANTHROPIC_API_KEY`; it never reaches the browser or the sandbox subprocess.
- Model id: `claude-sonnet-5-5`.
- Sandbox timeout: 20 s; max build size: 1,000,000 blocks; max 2 auto-fix retries per message.
- Rate limit: 30 messages per IP per day. Session TTL: 1 hour.
- Renders: views `iso`, `side`, `top`; PNG; size `(640, 480)`.
- Exports: `build.schem`, `build.litematic`, `build.py`.
- The generated script must assign the world to a variable named `w` (`w = c.World()`).
- Commit after each task on `main`; do not push.

## Review Focus

- Empty or whitespace-only message: 422, no LLM call made.
- Script that runs but leaves the world empty: reported to the agent as an error, never saved or rendered.
- Script that asks for a huge build (e.g. a 2000x2000 terrain): rejected by the size cap with a clear message.
- Hostile script (infinite loop, `import os`, `open("/etc/passwd")`, reading `ANTHROPIC_API_KEY`): killed or rejected, key never visible.
- Unknown or expired `session_id`: starts a fresh session instead of a 500; two simultaneous requests on one session do not corrupt it.
- Claude API failure or rate limit: friendly 503 to the page, no stack trace.

---

## File Structure

```
playground-api/
  app/main.py        FastAPI app, routes, CORS, wiring
  app/agent.py       prompt, reply parsing, generate→run→fix loop
  app/sandbox.py     validate_code, run_build (subprocess driver)
  app/runner.py      subprocess entry: exec script, write artifacts
  app/sessions.py    in-memory sessions with TTL + per-session lock
  app/limits.py      per-IP daily counter
  tests/             pytest, one file per module
  requirements.txt, Dockerfile, README.md (Space front matter)
playground.html, playground.js     page + behavior
styles.css                         playground rules appended
```

### Task 1: Code validator

**Files:**
- Create: `playground-api/app/__init__.py`, `playground-api/app/sandbox.py`, `playground-api/requirements.txt`
- Test: `playground-api/tests/test_validate.py`

**Interfaces:**
- Produces: `class CodeRejected(Exception)`; `validate_code(code: str) -> None` (raises `CodeRejected` with a human message).

- [ ] **Step 1: Write failing tests** in `test_validate.py`: `test_accepts_plain_build` (`import cantera as c\nw = c.World()\nw.box((0,0,0),(3,3,3),"stone")`), `test_rejects_import_os`, `test_rejects_open_call`, `test_rejects_dunder_attribute` (`().__class__`), `test_rejects_exec_eval_import`, `test_rejects_missing_w` (no assignment to `w`), `test_rejects_syntax_error`, `test_allows_math_random_numpy_imports`.
- [ ] **Step 2: Run** `cd playground-api && pytest tests/test_validate.py -v`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement `validate_code`** in `sandbox.py` with `ast`: allowlist imports `{cantera, math, random, numpy}`; reject names `open, exec, eval, compile, __import__, input, globals, locals, getattr, setattr`; reject any attribute starting with `__`; require a top-level assignment to `w`.
- [ ] **Step 4: Run tests.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(playground-api): AST validator for generated scripts`.

### Task 2: Sandboxed runner and artifacts

**Files:**
- Create: `playground-api/app/runner.py`
- Modify: `playground-api/app/sandbox.py`
- Test: `playground-api/tests/test_run_build.py`

**Interfaces:**
- Consumes: `validate_code`, `CodeRejected` (Task 1).
- Produces: `@dataclass BuildResult(dims: tuple[int,int,int], blocks: int, materials: list[tuple[str,int]], issues: list[str], files: dict[str,Path])` where `files` keys are `iso.png, side.png, top.png, build.schem, build.litematic, build.py`; `class BuildError(Exception)` (message is safe to show the LLM); `run_build(code: str, out_dir: Path) -> BuildResult`.
- `runner.py` CLI: `python -m app.runner <code_file> <out_dir>`; execs the script, then writes the three renders, both exports and `result.json`; exits non-zero on failure with the reason on stderr.

- [ ] **Step 1: Write failing tests** in `test_run_build.py`: `test_builds_tower_and_writes_all_files` (box + sphere script; asserts the six files exist, `blocks > 0`, `dims` matches bounds), `test_empty_world_raises_build_error`, `test_size_cap_raises_build_error` (a script filling a box above 1,000,000 blocks), `test_timeout_kills_infinite_loop` (`while True: pass`, expects `BuildError` mentioning "20"), `test_key_not_visible` (monkeypatch env `ANTHROPIC_API_KEY=secret`; script that tries `import os` is rejected by validation, and a direct test of the subprocess env asserts `ANTHROPIC_API_KEY` is absent), `test_socket_blocked` (call the runner with validation bypassed through an internal flag and a script that opens a socket; expects failure).
- [ ] **Step 2: Run** `pytest tests/test_run_build.py -v`. Expected: FAIL.
- [ ] **Step 3: Implement `runner.py`**: block `socket.socket` before exec; on Linux set `RLIMIT_AS` to 2 GB; exec the code with `{"c": cantera}`-style globals via `runpy`-free `exec`; read `w`; use `w.stats()` (`blocks`, `bounds`), `w.materials()`, `w.check()`; call `w.render(path, view=..., size=(640, 480))` for the three views and `w.save(...)` for both formats; copy the code to `build.py`.
- [ ] **Step 4: Implement `run_build`**: call `validate_code`, write the script to a temp file, `subprocess.run([sys.executable, "-I", "-m", "app.runner", ...], env={}, timeout=20, cwd=out_dir)`; map timeout, non-zero exit, empty world and size cap to `BuildError`.
- [ ] **Step 5: Run tests.** Expected: PASS (resource limits are skipped on Windows; run the full suite in WSL/Docker before Task 8).
- [ ] **Step 6: Look at the renders** from `test_builds_tower_and_writes_all_files` by eye. Spec risk: without Mojang textures the colors are flat. If they are unreadable, set a `background` and `supersample=2` in the runner; note the result in the commit message.
- [ ] **Step 7: Commit** `feat(playground-api): sandboxed build runner with renders and exports`.

### Task 3: Sessions and daily limits

**Files:**
- Create: `playground-api/app/sessions.py`, `playground-api/app/limits.py`
- Test: `playground-api/tests/test_sessions.py`, `playground-api/tests/test_limits.py`

**Interfaces:**
- Produces: `@dataclass Session(id: str, history: list[dict], code: str, last_result: BuildResult | None, lock: threading.Lock)`; `class SessionStore(ttl_seconds: int = 3600)` with `get_or_create(session_id: str | None) -> Session` and `purge() -> int`; `class DailyLimit(max_per_day: int = 30)` with `hit(ip: str) -> bool` (False when exceeded).
- Artifact dirs live at `/tmp/playground/<session_id>/`; `purge` deletes expired sessions' dirs.

- [ ] **Step 1: Write failing tests**: `test_unknown_id_creates_new_session`, `test_same_id_returns_same_session`, `test_expired_session_is_purged_and_dir_removed` (inject a clock), `test_limit_allows_30_then_blocks_31st`, `test_limit_resets_next_day` (inject a clock).
- [ ] **Step 2: Run** `pytest tests/test_sessions.py tests/test_limits.py -v`. Expected: FAIL.
- [ ] **Step 3: Implement both modules** with an injectable `now: Callable[[], float]`.
- [ ] **Step 4: Run tests.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(playground-api): session store and per-IP daily limit`.

### Task 4: Agent loop

**Files:**
- Create: `playground-api/app/agent.py`
- Test: `playground-api/tests/test_agent.py`

**Interfaces:**
- Consumes: `run_build`, `BuildError`, `BuildResult` (Task 2); `Session` (Task 3).
- Produces: `parse_reply(text: str) -> tuple[str, str]` (explanation, code from the single fenced ```python block; raises `ValueError` if none); `class LLMUnavailable(Exception)`; `@dataclass TurnResult(reply: str, code: str, build: BuildResult)`; `run_turn(session: Session, message: str, out_dir: Path, complete: Callable[[str, list[dict]], str]) -> TurnResult`, where `complete(system, messages)` returns the model text. The real `complete` wraps the `anthropic` client (model from Global Constraints, `max_tokens=4000`) and raises `LLMUnavailable` on API errors.
- System prompt = `cantera.guide()` + rules: reply with 1–3 sentences then exactly one python block; the script always creates `w`; for edits return the full updated script, not a diff; the current script is provided each turn.

- [ ] **Step 1: Write failing tests** with a scripted fake `complete`: `test_parse_reply_extracts_code`, `test_parse_reply_without_block_raises`, `test_successful_turn_updates_session_code_and_history`, `test_failed_build_retries_with_error_then_succeeds` (first reply bad code, second good; asserts the second call's messages contain the `BuildError` text), `test_gives_up_after_two_retries` (3 bad replies → raises `BuildError`, session code unchanged), `test_edit_turn_sends_current_code` (second turn's messages include the previous code).
- [ ] **Step 2: Run** `pytest tests/test_agent.py -v`. Expected: FAIL.
- [ ] **Step 3: Implement `parse_reply`, `run_turn` and the Anthropic-backed `complete`.** `run_turn` must hold `session.lock` for its whole duration.
- [ ] **Step 4: Run tests.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(playground-api): agent loop with auto-fix retries`.

### Task 5: HTTP API

**Files:**
- Create: `playground-api/app/main.py`
- Test: `playground-api/tests/test_api.py`

**Interfaces:**
- Consumes: Tasks 2–4. Dependency-injectable `complete` and clock so tests never hit Claude.
- Produces: `POST /chat` body `{"session_id": str|null, "message": str}` → `{"session_id", "reply", "code", "renders": {"iso","side","top"}, "stats": {"dims":[x,y,z], "blocks", "materials": [[name,count],...], "issues": [...]}, "files": {"schem","litematic","py"}}` where renders and files are relative URLs of `GET /files/{session_id}/{name}`; `GET /files/{session_id}/{name}` serves only the six known names (anything else 404) with `Content-Disposition: attachment` for exports; `GET /health`.
- Errors: empty message 422; limit exceeded 429; `LLMUnavailable` 503 `{"detail": "El agente no está disponible, intenta en un momento"}`; `BuildError` after retries 422 with its message.
- CORS allows `https://cantera.cc` and `http://localhost:*` origins.

- [ ] **Step 1: Write failing tests** with `TestClient`: `test_chat_happy_path_returns_renders_stats_files`, `test_empty_message_422_and_llm_not_called`, `test_whitespace_message_422`, `test_limit_429_after_30`, `test_llm_unavailable_503_without_traceback`, `test_unknown_session_id_gets_new_session`, `test_second_message_edits_same_build` (same `session_id`, asserts the fake LLM saw the first code), `test_concurrent_same_session_serialized` (two threads, no corruption of history length), `test_files_rejects_unknown_name_and_path_traversal`, `test_cors_header_for_cantera_cc`.
- [ ] **Step 2: Run** `pytest tests/test_api.py -v`. Expected: FAIL.
- [ ] **Step 3: Implement `main.py`** with an app factory `create_app(complete=..., now=...)` and a module-level `app = create_app()` reading `ANTHROPIC_API_KEY`; client IP from `X-Forwarded-For` first hop when present; a background purge on each request.
- [ ] **Step 4: Run the full suite** `pytest -v`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(playground-api): /chat and /files endpoints`.

### Task 6: Playground page

**Files:**
- Create: `playground.html`, `playground.js`
- Modify: `styles.css` (append `.pg-*` rules, reusing existing tokens/cards/code-block styles)
- Test: manual browser check against a local `uvicorn app.main:app` using the real key.

**Interfaces:**
- Consumes: `POST /chat` and file URLs from Task 5. API base read from `window.PLAYGROUND_API` (default `http://localhost:8000`; set to the Space URL in Task 8).
- Produces: `sendMessage(text: string): Promise<void>` in `playground.js`; session id kept in `sessionStorage` (wrapped in try/catch).

- [ ] **Step 1: Build `playground.html`** from an existing page's head/nav/footer (copy from `editor.html`), two-column layout, stacking under 900 px: chat (messages, collapsible `<details>` code per answer, input + send) and preview (three render tabs/thumbs, summary X×Y×Z / blocks / top materials, three download buttons plus "Copiar .py").
- [ ] **Step 2: Implement `playground.js`**: send message, disable input while waiting, show "pensando…" and, on first request, "despertando servidor" if it takes over 5 s; render reply, code and preview; map 422/429/503 to readable Spanish/English messages using the site's i18n approach (check how `app.js` handles EN/ES and follow it).
- [ ] **Step 3: Verify in the browser** (webapp-testing skill): ask for "una torre de piedra", see renders and stats; ask "hazla más alta", see updated renders; click each download and confirm the file is non-empty; try an empty message and a 429 (set the limit to 1 temporarily).
- [ ] **Step 4: Commit** `feat: playground page`.

### Task 7: Site integration

**Files:**
- Modify: nav/footer in every `*.html` that shares them, `sitemap.xml`, `_redirects`, cache-bust query strings on `styles.css`/`app.js` (follow commit `c7d922d`).

- [ ] **Step 1:** Add a "Playground" nav and footer link to every page, matching how "Get started" was added.
- [ ] **Step 2:** Add `/playground` to `sitemap.xml` and a clean-URL rule to `_redirects`; add a rule that 404s `/playground-api/*` so the backend source is not served by Pages.
- [ ] **Step 3:** Bump the cache-bust version and check three random pages render the new nav.
- [ ] **Step 4: Commit** `feat: link playground in nav, sitemap and redirects`.

### Task 8: Deploy and smoke test

**Files:**
- Create: `playground-api/Dockerfile`, `playground-api/README.md` (HF Space front matter: `sdk: docker`, `app_port: 7860`)
- Modify: `playground.html` (set `window.PLAYGROUND_API` to the Space URL)

- [ ] **Step 1:** Write the Dockerfile: `python:3.11-slim`, install `requirements.txt` (includes `cantera-mc`, `numpy`), run as a non-root user, `uvicorn app.main:app --host 0.0.0.0 --port 7860`.
- [ ] **Step 2:** `docker build` and run the full `pytest` inside the container so the Linux-only resource limits are exercised. Expected: PASS.
- [ ] **Step 3:** Create the Space, add the secret `ANTHROPIC_API_KEY`, push `playground-api/` to it. (Outward-facing: confirm with ian before creating the Space or pushing anything.)
- [ ] **Step 4:** Smoke test from the live page: build, edit, download all three files, import the `.schem`/`.litematic` into Minecraft if available; confirm `/health` and the cold-start message.
- [ ] **Step 5: Commit** `feat: deploy config for the playground API`.

## Out of scope

Three.js interactive viewer (spec phase 6) becomes its own spec and plan once this ships.
