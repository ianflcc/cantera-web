"""Per-IP daily message counter."""
import threading
import time
from typing import Callable


class DailyLimit:
    def __init__(self, max_per_day: int = 30, now: Callable[[], float] = time.time):
        self.max = max_per_day
        self.now = now
        self._counts: dict[tuple[int, str], int] = {}
        self._lock = threading.Lock()

    def hit(self, ip: str) -> bool:
        """Count one message; False when `ip` is over today's quota (UTC day)."""
        day = int(self.now() // 86400)
        with self._lock:
            self._counts = {k: v for k, v in self._counts.items() if k[0] == day}
            n = self._counts.get((day, ip), 0)
            if n >= self.max:
                return False
            self._counts[(day, ip)] = n + 1
            return True
