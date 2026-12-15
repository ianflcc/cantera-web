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


def palette_of(*specs):
    w = c.World()
    for i, spec in enumerate(specs):
        w.set((i, 0, 0), spec)
    return shell_data(w)["palette"]


def test_stairs_key_is_canonical_with_defaults():
    assert palette_of("oak_stairs[shape=inner_left,facing=east]") == ["oak_stairs[facing=east,half=bottom,shape=inner_left]"]
    assert palette_of("oak_stairs") == ["oak_stairs[facing=north,half=bottom,shape=straight]"]


def test_slab_key():
    assert palette_of("stone_slab[type=top]") == ["stone_slab[type=top]"]
    assert palette_of("minecraft:stone_slab") == ["stone_slab[type=bottom]"]


def test_waterlogged_dropped():
    assert palette_of("stone_slab[type=top,waterlogged=true]") == ["stone_slab[type=top]"]


def test_other_blocks_have_plain_names():
    assert sorted(palette_of("minecraft:stone", "oak_door[facing=north]")) == ["oak_door", "stone"]


def test_same_stairs_share_one_palette_entry():
    assert len(palette_of("oak_stairs", "oak_stairs[facing=north]")) == 1


def test_too_large_shell_has_no_blocks():
    s = shell_data(hollow((0, 0, 0), (4, 4, 4)), cap=50)
    assert s == {"too_large": True, "total": 98}


def test_cap_boundary_is_inclusive():
    assert shell_data(hollow((0, 0, 0), (4, 4, 4)), cap=98)["too_large"] is False


def test_default_cap_is_small():
    assert SHELL_CAP == 20_000
