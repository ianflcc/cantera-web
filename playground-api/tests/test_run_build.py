import pytest

from app import sandbox
from app.sandbox import BuildError, run_build

TOWER = """import cantera as c
w = c.World()
w.box((0, 0, 0), (6, 0, 6), "grass_block")
w.box((1, 1, 1), (5, 8, 5), "stone_bricks", hollow=True)
w.sphere((3, 10, 3), 3, "oak_planks")
"""
FILES = {"iso.png", "build.schem", "build.litematic", "build.py"}
BIG = """import cantera as c
w = c.World()
w.box((0, 0, 0), (60, 60, 60), "stone", hollow=True)
"""


def test_builds_tower_and_writes_all_files(tmp_path):
    r = run_build(TOWER, tmp_path)
    assert set(r.files) == FILES
    assert all(p.exists() and p.stat().st_size > 0 for p in r.files.values())
    assert r.blocks > 0
    assert r.dims[0] == 7 and r.dims[2] == 7 and r.dims[1] >= 13
    assert r.materials[0][1] >= r.materials[-1][1]
    assert r.files["build.py"].read_text() == TOWER


def test_empty_world_raises_build_error(tmp_path):
    with pytest.raises(BuildError, match="empty"):
        run_build("import cantera as c\nw = c.World()", tmp_path)
    assert not (tmp_path / "iso.png").exists()


def test_script_error_message_reaches_caller(tmp_path):
    with pytest.raises(BuildError, match="ZeroDivisionError"):
        run_build("import cantera as c\nw = c.World()\nx = 1 / 0", tmp_path)


def test_failed_build_keeps_previous_files(tmp_path):
    run_build(TOWER, tmp_path)
    with pytest.raises(BuildError):
        run_build("import cantera as c\nw = c.World()", tmp_path)
    assert (tmp_path / "build.py").read_text() == TOWER


def test_size_cap_raises_build_error(tmp_path):
    big = 'import cantera as c\nw = c.World()\nw.box((0,0,0),(1500,0,1500),"stone")'
    with pytest.raises(BuildError, match="too large"):
        run_build(big, tmp_path)


def test_timeout_kills_infinite_loop(tmp_path, monkeypatch):
    monkeypatch.setattr(sandbox, "TIMEOUT_S", 3)
    with pytest.raises(BuildError, match=r"3 seconds.*too big for the playground"):
        run_build("import cantera as c\nw = c.World()\nwhile True:\n    pass", tmp_path)


def test_key_not_visible(tmp_path, monkeypatch):
    monkeypatch.setenv("OPENROUTER_API_KEY", "secret")
    with pytest.raises(BuildError):
        run_build("import os\nimport cantera as c\nw = c.World()\nw.set((0,0,0),'stone')", tmp_path)
    assert "OPENROUTER_API_KEY" not in sandbox._child_env()


def test_socket_blocked(tmp_path):
    code = "import socket\nimport cantera as c\nw = c.World()\nsocket.socket()"
    with pytest.raises(BuildError, match="[Nn]etwork"):
        run_build(code, tmp_path, _validate=False)


def test_materials_are_grouped_by_block_name_without_states(tmp_path):
    code = ('import cantera as c\nw = c.World()\n'
            'w.set((0,0,0),"oak_stairs[facing=north]")\nw.set((1,0,0),"oak_stairs[facing=east]")\nw.set((2,0,0),"stone")')
    r = run_build(code, tmp_path)
    assert dict(r.materials) == {"oak_stairs": 2, "stone": 1}
    assert r.materials[0][0] == "oak_stairs"


def test_build_result_has_shell(tmp_path):
    r = run_build(TOWER, tmp_path)
    assert r.shell["too_large"] is False
    assert r.shell["total"] == len(r.shell["blocks"])
    assert "stone_bricks" in r.shell["palette"]
    assert not (tmp_path / "shell.json").exists()


def test_big_build_is_not_drawn(tmp_path):
    r = run_build(BIG, tmp_path)
    assert r.shell["too_large"] is True and r.shell["total"] > 20_000
    assert "blocks" not in r.shell
    assert "iso.png" not in r.files and not (tmp_path / "iso.png").exists()
    assert {"build.schem", "build.litematic", "build.py"} <= set(r.files)


def test_big_build_removes_previous_render(tmp_path):
    run_build(TOWER, tmp_path)
    assert (tmp_path / "iso.png").exists()
    run_build(BIG, tmp_path)
    assert not (tmp_path / "iso.png").exists()
