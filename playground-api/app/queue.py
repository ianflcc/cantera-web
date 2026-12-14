"""Global FIFO gate: one LLM turn at a time, so a free API is not overloaded."""
import threading
from contextlib import contextmanager


class QueueFull(Exception):
    """Too many requests are already waiting."""


class TurnQueue:
    def __init__(self, max_waiting: int = 5):
        self.max_waiting = max_waiting
        self._cond = threading.Condition()
        self._next = 0     # next ticket to hand out
        self._serving = 0  # ticket allowed to run now

    @contextmanager
    def slot(self):
        """Wait for our turn (arrival order); QueueFull if `max_waiting` are already waiting."""
        with self._cond:
            if self._next - self._serving > self.max_waiting:
                raise QueueFull
            ticket = self._next
            self._next += 1
            while self._serving != ticket:
                self._cond.wait()
        try:
            yield
        finally:
            with self._cond:
                self._serving += 1
                self._cond.notify_all()
