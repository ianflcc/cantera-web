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

FastAPI service behind `https://cantera.cc/playground`. `POST /chat` asks Claude for a
cantera script, runs it in a locked-down subprocess and returns renders, stats and
`.schem` / `.litematic` / `.py` downloads.

Secret required: `ANTHROPIC_API_KEY` (Space settings → Secrets).

## Local

```
pip install -r requirements.txt   # plus a cantera-mc wheel
pytest
ANTHROPIC_API_KEY=... uvicorn app.main:app --port 8000
```

Limits: 30 messages per IP per day, 20 s and 1,000,000 blocks per build, 1 h sessions.
