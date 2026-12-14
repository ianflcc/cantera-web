from app.sessions import SessionStore


class Clock:
    def __init__(self):
        self.t = 1000.0

    def __call__(self):
        return self.t


def make(tmp_path, clock=None):
    return SessionStore(ttl_seconds=3600, now=clock or Clock(), root=tmp_path)


def test_unknown_id_creates_new_session(tmp_path):
    s = make(tmp_path).get_or_create("../../evil")
    assert s.id != "../../evil" and s.history == [] and s.code == ""
    assert s.dir.parent == tmp_path


def test_none_id_creates_session(tmp_path):
    assert make(tmp_path).get_or_create(None).id


def test_same_id_returns_same_session(tmp_path):
    store = make(tmp_path)
    a = store.get_or_create(None)
    assert store.get_or_create(a.id) is a


def test_expired_session_is_purged_and_dir_removed(tmp_path):
    clock = Clock()
    store = make(tmp_path, clock)
    s = store.get_or_create(None)
    s.dir.mkdir(parents=True)
    (s.dir / "build.py").write_text("x")
    clock.t += 3601
    assert store.purge() == 1
    assert not s.dir.exists()
    assert store.get_or_create(s.id) is not s


def test_active_session_survives_purge(tmp_path):
    clock = Clock()
    store = make(tmp_path, clock)
    s = store.get_or_create(None)
    clock.t += 3000
    store.get_or_create(s.id)
    clock.t += 3000
    assert store.purge() == 0
