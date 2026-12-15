import threading
import time

import pytest
from fastapi.testclient import TestClient

from app.agent import LLMUnavailable
from app.main import create_app

GOOD = 'import cantera as c\nw = c.World()\nw.box((0,0,0),(2,2,2),"stone")'
GOOD2 = 'import cantera as c\nw = c.World()\nw.box((0,0,0),(2,5,2),"stone")'


class Fake:
    def __init__(self, *codes, delay=0.0, exc=None):
        self.codes, self.delay, self.exc = list(codes), delay, exc
        self.calls = []

    def __call__(self, system, messages):
        self.calls.append([dict(m) for m in messages])
        if self.exc:
            raise self.exc
        time.sleep(self.delay)
        code = self.codes.pop(0) if len(self.codes) > 1 else self.codes[0]
        return f"Hecho.\n```python\n{code}\n```"


def client(fake, tmp_path, **kw):
    return TestClient(create_app(complete=fake, store_root=tmp_path, **kw))


def chat(c, message="una torre", session_id=None, **kw):
    return c.post("/chat", json={"session_id": session_id, "message": message}, **kw)


def test_chat_happy_path_returns_renders_stats_files(tmp_path):
    c = client(Fake(GOOD), tmp_path)
    r = chat(c)
    assert r.status_code == 200
    d = r.json()
    assert d["reply"] == "Hecho." and d["code"] == GOOD and d["session_id"]
    assert d["stats"]["dims"] == [3, 3, 3] and d["stats"]["blocks"] == 27
    assert d["stats"]["materials"] == [["stone", 27]]
    assert set(d["renders"]) == {"iso"} and set(d["files"]) == {"schem", "litematic", "py"}
    assert d["shell"]["palette"] == ["stone"] and d["shell"]["too_large"] is False
    assert c.get(d["renders"]["iso"].replace("iso.png", "side.png")).status_code == 404
    png = c.get(d["renders"]["iso"])
    assert png.status_code == 200 and png.headers["content-type"] == "image/png"
    dl = c.get(d["files"]["schem"])
    assert dl.status_code == 200 and len(dl.content) > 0
    assert "attachment" in dl.headers["content-disposition"]
    assert c.get(d["files"]["py"]).text == GOOD


@pytest.mark.parametrize("msg", ["", "   \n\t "])
def test_empty_or_whitespace_message_422_and_llm_not_called(tmp_path, msg):
    fake = Fake(GOOD)
    assert chat(client(fake, tmp_path), msg).status_code == 422
    assert fake.calls == []


def test_limit_429_after_quota(tmp_path):
    c = client(Fake(GOOD), tmp_path, max_per_day=2)
    assert chat(c).status_code == 200 and chat(c).status_code == 200
    assert chat(c).status_code == 429
    other = chat(c, headers={"X-Forwarded-For": "9.9.9.9, 10.0.0.1"})
    assert other.status_code == 200


def test_llm_unavailable_503_without_traceback(tmp_path):
    c = client(Fake(GOOD, exc=LLMUnavailable("rate limit sk-secret")), tmp_path)
    r = chat(c)
    assert r.status_code == 503
    assert r.json() == {"detail": "El agente no está disponible, intenta en un momento"}
    assert "Traceback" not in r.text and "sk-secret" not in r.text


def test_build_failure_after_retries_is_422(tmp_path):
    r = chat(client(Fake("w = ("), tmp_path))
    assert r.status_code == 422 and "Syntax error" in r.json()["detail"]


def test_unknown_session_id_gets_new_session(tmp_path):
    r = chat(client(Fake(GOOD), tmp_path), session_id="nope")
    assert r.status_code == 200 and r.json()["session_id"] != "nope"


def test_second_message_edits_same_build(tmp_path):
    fake = Fake(GOOD, GOOD2)
    c = client(fake, tmp_path)
    sid = chat(c).json()["session_id"]
    r = chat(c, "más alta", session_id=sid)
    assert r.json()["session_id"] == sid and r.json()["stats"]["dims"] == [3, 6, 3]
    assert GOOD in fake.calls[1][-1]["content"]


def test_concurrent_same_session_serialized(tmp_path):
    fake = Fake(GOOD, delay=0.3)
    app = create_app(complete=fake, store_root=tmp_path)
    c = TestClient(app)
    sid = chat(c).json()["session_id"]
    out = []
    ts = [threading.Thread(target=lambda: out.append(chat(c, session_id=sid).status_code)) for _ in range(2)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    assert out == [200, 200]
    assert len(app.state.store.get_or_create(sid).history) == 6  # 3 turns, none interleaved/lost


@pytest.mark.parametrize("path", ["secret.txt", "result.json", "..%2F..%2Fapp%2Fmain.py", "iso.png.bak"])
def test_files_rejects_unknown_name_and_path_traversal(tmp_path, path):
    c = client(Fake(GOOD), tmp_path)
    sid = chat(c).json()["session_id"]
    (tmp_path / sid / "secret.txt").write_text("x")
    assert c.get(f"/files/{sid}/{path}").status_code == 404
    assert c.get("/files/..%2F/iso.png").status_code == 404
    assert c.get("/files/does-not-exist/iso.png").status_code == 404


def test_cors_header_for_cantera_cc(tmp_path):
    c = client(Fake(GOOD), tmp_path)
    r = c.get("/health", headers={"Origin": "https://cantera.cc"})
    assert r.headers["access-control-allow-origin"] == "https://cantera.cc"
    assert c.get("/health", headers={"Origin": "http://localhost:8123"}).headers["access-control-allow-origin"] == "http://localhost:8123"
    assert "access-control-allow-origin" not in c.get("/health", headers={"Origin": "https://evil.example"}).headers


def test_llm_calls_are_serialized_across_sessions(tmp_path):
    active, peak = [0], [0]
    lock = threading.Lock()

    def complete(system, messages):
        with lock:
            active[0] += 1
            peak[0] = max(peak[0], active[0])
        time.sleep(0.2)
        with lock:
            active[0] -= 1
        return f"ok\n```python\n{GOOD}\n```"

    c = TestClient(create_app(complete=complete, store_root=tmp_path))
    codes = []
    ts = [threading.Thread(target=lambda: codes.append(chat(c).status_code)) for _ in range(3)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    assert codes == [200, 200, 200] and peak[0] == 1


def test_full_queue_is_503_and_skips_llm(tmp_path):
    started = threading.Event()
    release = threading.Event()
    calls = []

    def complete(system, messages):
        calls.append(1)
        started.set()
        release.wait(5)
        return f"ok\n```python\n{GOOD}\n```"

    c = TestClient(create_app(complete=complete, store_root=tmp_path, max_queue=1))
    first = threading.Thread(target=lambda: chat(c))
    first.start()
    started.wait(5)
    second = threading.Thread(target=lambda: chat(c))  # takes the one waiting spot
    second.start()
    time.sleep(0.2)
    r = chat(c)
    assert r.status_code == 503 and "ocupado" in r.json()["detail"]
    release.set()
    first.join(); second.join()
    assert len(calls) == 2


def test_big_build_returns_no_render(tmp_path):
    big = """import cantera as c
w = c.World()
w.box((0,0,0),(60,60,60),"stone",hollow=True)"""
    d = chat(client(Fake(big), tmp_path)).json()
    assert d["renders"] == {} and d["shell"]["too_large"] is True
    assert set(d["files"]) == {"schem", "litematic", "py"}


def test_chat_response_is_gzipped(tmp_path):
    mid = """import cantera as c
w = c.World()
w.box((0,0,0),(30,30,30),"stone",hollow=True)"""
    r = chat(client(Fake(mid), tmp_path), headers={"Accept-Encoding": "gzip"})
    assert r.headers["content-encoding"] == "gzip"
    assert r.json()["shell"]["total"] > 1000
