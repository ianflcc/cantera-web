"""HTTP API: POST /chat, GET /files/{session_id}/{name}, GET /health."""
import logging
import os
import re
import time
from typing import Callable, Optional

from fastapi import BackgroundTasks, FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel

from app.agent import LLMUnavailable, default_complete, run_turn
from app.limits import DailyLimit
from app.queue import QueueFull, TurnQueue
from app.sandbox import BuildError
from app.sessions import SessionStore

MAX_MESSAGE_CHARS = 2000
RENDERS = {"iso": "iso.png"}
EXPORTS = {"schem": "build.schem", "litematic": "build.litematic", "py": "build.py"}
KNOWN_FILES = {**{v: "image/png" for v in RENDERS.values()},
               **{v: "application/octet-stream" for v in EXPORTS.values()}}
SESSION_ID = re.compile(r"^[0-9a-f]{32}$")
BUSY = "El playground está ocupado, intenta en un minuto"
UNAVAILABLE = "El agente no está disponible, intenta en un momento"


class ChatRequest(BaseModel):
    session_id: Optional[str] = None
    message: str


def client_ip(request: Request) -> str:
    fwd = request.headers.get("x-forwarded-for")
    if fwd:
        return fwd.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def create_app(complete: Optional[Callable] = None, now: Callable[[], float] = time.time,
               store_root=None, max_per_day: int = 30, max_queue: int = 5) -> FastAPI:
    complete = complete or default_complete()
    store = SessionStore(now=now, root=store_root)
    limit = DailyLimit(max_per_day, now=now)
    queue = TurnQueue(max_queue)

    app = FastAPI(title="cantera playground")
    app.state.store = store
    app.add_middleware(GZipMiddleware, minimum_size=500)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["https://cantera.cc"],
        allow_origin_regex=r"^http://(localhost|127\.0\.0\.1)(:\d+)?$",
        allow_methods=["GET", "POST"],
        allow_headers=["*"],
    )

    def url(sid: str, name: str) -> str:
        return f"/files/{sid}/{name}"

    @app.get("/health")
    def health():
        return {"ok": True}

    @app.post("/chat")
    def chat(req: ChatRequest, request: Request, background: BackgroundTasks):
        background.add_task(store.purge)
        message = req.message.strip()
        if not message or len(message) > MAX_MESSAGE_CHARS:
            raise HTTPException(422, f"El mensaje debe tener entre 1 y {MAX_MESSAGE_CHARS} caracteres")
        if not limit.hit(client_ip(request)):
            raise HTTPException(429, "Alcanzaste el límite de mensajes de hoy, vuelve mañana")
        session = store.get_or_create(req.session_id)
        try:
            with queue.slot():
                turn = run_turn(session, message, session.dir, complete)
        except QueueFull:
            raise HTTPException(503, BUSY) from None
        except LLMUnavailable as e:
            logging.getLogger("uvicorn.error").warning("LLM unavailable: %s", e)
            raise HTTPException(503, UNAVAILABLE) from None
        except BuildError as e:
            raise HTTPException(422, str(e)) from None
        b = turn.build
        return {
            "session_id": session.id,
            "reply": turn.reply,
            "code": turn.code,
            "renders": {k: url(session.id, v) for k, v in RENDERS.items() if v in b.files},
            "shell": b.shell,
            "stats": {"dims": list(b.dims), "blocks": b.blocks,
                      "materials": [list(m) for m in b.materials], "issues": b.issues},
            "files": {k: url(session.id, v) for k, v in EXPORTS.items()},
        }

    @app.get("/files/{session_id}/{name}")
    def files(session_id: str, name: str):
        path = store.root / session_id / name
        if not SESSION_ID.match(session_id) or name not in KNOWN_FILES or not path.is_file():
            raise HTTPException(404, "Not found")
        is_export = name in EXPORTS.values()
        return FileResponse(
            path, media_type=KNOWN_FILES[name],
            filename=name if is_export else None,
            content_disposition_type="attachment" if is_export else "inline",
            headers={"Cache-Control": "no-store"},
        )

    return app


app = create_app()
