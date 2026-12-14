import threading
import time

import pytest

from app.queue import QueueFull, TurnQueue


def test_runs_one_at_a_time_in_arrival_order():
    q = TurnQueue(max_waiting=10)
    order, active, peak = [], [0], [0]

    def job(i):
        with q.slot():
            active[0] += 1
            peak[0] = max(peak[0], active[0])
            time.sleep(0.05)
            order.append(i)
            active[0] -= 1

    threads = []
    for i in range(5):
        t = threading.Thread(target=job, args=(i,))
        threads.append(t)
        t.start()
        time.sleep(0.01)  # fix arrival order
    [t.join() for t in threads]
    assert peak[0] == 1 and order == [0, 1, 2, 3, 4]


def test_queue_full_raises_and_does_not_block_others():
    q = TurnQueue(max_waiting=1)
    gate = threading.Event()

    def hold():
        with q.slot():
            gate.wait(2)

    a = threading.Thread(target=hold)
    a.start()
    time.sleep(0.05)
    b = threading.Thread(target=hold)  # fills the single waiting spot
    b.start()
    time.sleep(0.05)
    with pytest.raises(QueueFull):
        with q.slot():
            pass
    gate.set()
    a.join(); b.join()
    with q.slot():  # usable again afterwards
        pass


def test_slot_released_when_job_raises():
    q = TurnQueue()
    with pytest.raises(ValueError):
        with q.slot():
            raise ValueError
    with q.slot():
        pass
