---
title: cantera playground
emoji: 🧱
colorFrom: yellow
colorTo: gray
sdk: docker
app_port: 7860
pinned: false
---

# cantera playground API

FastAPI service behind `https://cantera.cc/playground`. `POST /chat` asks a free OpenRouter model for a
cantera script, runs it in a locked-down subprocess and returns the visible block shell
(for the browser's 3D viewer, small builds only: over 20,000 exposed blocks it is not drawn), one
isometric PNG fallback (`shell.palette` entries are plain block names, except stairs and slabs, which carry
their states: `oak_stairs[facing=north,half=bottom,shape=straight]`, `stone_slab[type=bottom]`), stats and `.schem` / `.litematic` / `.py` downloads.

Secret required: `OPENROUTER_API_KEY` (Space settings → Secrets). Optional variable: `PLAYGROUND_MODEL` (default `nvidia/nemotron-3-ultra-550b-a55b:free`).

## Local

```
pip install -r requirements.txt   # plus a cantera-mc wheel
pytest
OPENROUTER_API_KEY=... uvicorn app.main:app --port 8000
```

Limits: 30 messages per IP per day, 20 s and 1,000,000 blocks per build, 1 h sessions, one model call at a time (FIFO queue, 5 waiting max).
