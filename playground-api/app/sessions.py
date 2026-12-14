"""In-memory chat sessions with a TTL, one artifact directory each."""
import shutil
import tempfile
import threading
import time
import uuid
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable, Optional

from app.sandbox import BuildResult


@dataclass
class Session:
    id: str
    dir: Path
    history: list = field(default_factory=list)
    code: str = ""
    last_result: Optional[BuildResult] = None
    lock: threading.Lock = field(default_factory=threading.Lock)
    last_seen: float = 0.0


class SessionStore:
    def __init__(self, ttl_seconds: int = 3600, now: Callable[[], float] = time.time,
                 root: Optional[Path] = None):
        self.ttl = ttl_seconds
        self.now = now
        self.root = Path(root) if root else Path(tempfile.gettempdir()) / "playground"
        self._sessions: dict[str, Session] = {}
        self._mutex = threading.Lock()

    def get_or_create(self, session_id: Optional[str]) -> Session:
        """Known live id → that session; anything else → a fresh server-made id."""
        with self._mutex:
            s = self._sessions.get(session_id) if session_id else None
            if s is None:
                new_id = uuid.uuid4().hex
                s = self._sessions[new_id] = Session(id=new_id, dir=self.root / new_id)
            s.last_seen = self.now()
            return s

    def purge(self) -> int:
        """Drop sessions idle past the TTL (unless mid-request) and delete their files."""
        cutoff = self.now() - self.ttl
        with self._mutex:
            stale = [s for s in self._sessions.values() if s.last_seen < cutoff and not s.lock.locked()]
            for s in stale:
                del self._sessions[s.id]
        for s in stale:
            shutil.rmtree(s.dir, ignore_errors=True)
        return len(stale)
