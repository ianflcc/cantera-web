import cantera as c

from app.runner import SHELL_CAP, shell_data


def hollow(lo, hi, name="stone_bricks"):
    w = c.World()
    w.box(lo, hi, name, hollow=True)
    return w


def test_hollow_box_shell_excludes_interior():
    s = shell_data(hollow((0, 0, 0), (4, 4, 4)))
    assert s["total"] == 98 and len(s["blocks"]) == 98
    assert s["too_large"] is False


def test_world_coordinates():
    s = shell_data(hollow((10, 20, 30), (12, 22, 32)))
    for x, y, z, i in s["blocks"]:
        assert 10 <= x <= 12 and 20 <= y <= 22 and 30 <= z <= 32
        assert 0 <= i < len(s["palette"])


def test_palette_has_no_prefix_or_state():
    w = c.World()
    w.set((0, 0, 0), "oak_stairs[facing=north]")
    w.set((1, 0, 0), "minecraft:stone")
    s = shell_data(w)
    assert sorted(s["palette"]) == ["oak_stairs", "stone"]


def test_too_large_shell_has_no_blocks():
    s = shell_data(hollow((0, 0, 0), (4, 4, 4)), cap=50)
    assert s == {"too_large": True, "total": 98}


def test_cap_boundary_is_inclusive():
    assert shell_data(hollow((0, 0, 0), (4, 4, 4)), cap=98)["too_large"] is False


def test_default_cap_is_small():
    assert SHELL_CAP == 20_000
