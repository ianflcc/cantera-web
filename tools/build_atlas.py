"""Builds textures/atlas.png + textures/atlas.json for the playground viewer.

Source: ProgrammerArt by deathcap, CC BY 4.0 (original textures, not Mojang's):
https://github.com/deathcap/ProgrammerArt

    python tools/build_atlas.py <path to ProgrammerArt checkout> [out_dir=textures]

Needs Pillow. `atlas.json`: {"tile": 16, "cols": C, "rows": R, "blocks": {name: [top, side, bottom]}}
where each face is a tile index into the atlas (row-major, 16 px tiles).
"""
import json
import sys
from pathlib import Path

from PIL import Image

TILE = 16
GRASS = (112, 178, 72)
FOLIAGE = (78, 150, 48)

COLORS = ["white", "orange", "magenta", "light_blue", "yellow", "lime", "pink", "gray",
          "light_gray", "cyan", "purple", "blue", "brown", "green", "red", "black"]
OLD_COLOR = {"light_gray": "silver"}
WOODS = {"oak": "oak", "spruce": "spruce", "birch": "birch", "jungle": "jungle",
         "acacia": "acacia", "dark_oak": "big_oak"}
DOORS = {"oak": "wood", "spruce": "spruce", "birch": "birch", "jungle": "jungle",
         "acacia": "acacia", "dark_oak": "dark_oak", "iron": "iron"}


def table() -> dict:
    """Modern block name -> (top, side, bottom) source tile names; one name means all faces."""
    t = {
        "stone": "stone", "granite": "stone_granite", "polished_granite": "stone_granite_smooth",
        "diorite": "stone_diorite", "polished_diorite": "stone_diorite_smooth",
        "andesite": "stone_andesite", "polished_andesite": "stone_andesite_smooth",
        "smooth_stone": "stone", "cobblestone": "cobblestone", "mossy_cobblestone": "cobblestone_mossy",
        "stone_bricks": "stonebrick", "mossy_stone_bricks": "stonebrick_mossy",
        "cracked_stone_bricks": "stonebrick_cracked", "chiseled_stone_bricks": "stonebrick_carved",
        "bricks": "brick", "nether_bricks": "nether_brick", "end_stone_bricks": "end_bricks",
        "prismarine_bricks": "prismarine_bricks", "prismarine": "prismarine_rough",
        "dark_prismarine": "prismarine_dark", "netherrack": "netherrack", "end_stone": "end_stone",
        "obsidian": "obsidian", "bedrock": "bedrock", "dirt": "dirt", "coarse_dirt": "coarse_dirt",
        "podzol": ("dirt_podzol_top", "dirt_podzol_side", "dirt"), "mycelium": ("mycelium_top", "mycelium_side", "dirt"),
        "grass_block": ("grass_top", "grass_side", "dirt"), "dirt_path": ("grass_path_top", "grass_path_side", "dirt"),
        "farmland": ("farmland_dry", "dirt", "dirt"),
        "sand": "sand", "red_sand": "red_sand", "gravel": "gravel", "clay": "clay", "snow_block": "snow",
        "ice": "ice", "packed_ice": "ice_packed", "soul_sand": "soul_sand", "sponge": "sponge",
        "glass": "glass", "glass_pane": "glass", "glowstone": "glowstone", "sea_lantern": "sea_lantern",
        "bookshelf": ("planks_oak", "bookshelf", "planks_oak"),
        "crafting_table": ("crafting_table_top", "crafting_table_side", "planks_oak"),
        "furnace": ("furnace_top", "furnace_side", "furnace_top"),
        "tnt": ("tnt_top", "tnt_side", "tnt_bottom"), "hay_block": ("hay_block_top", "hay_block_side", "hay_block_top"),
        "melon": ("melon_top", "melon_side", "melon_top"), "pumpkin": ("pumpkin_top", "pumpkin_side", "pumpkin_top"),
        "carved_pumpkin": ("pumpkin_top", "pumpkin_face_off", "pumpkin_top"),
        "sandstone": ("sandstone_top", "sandstone_normal", "sandstone_bottom"),
        "chiseled_sandstone": ("sandstone_top", "sandstone_carved", "sandstone_bottom"),
        "smooth_sandstone": "sandstone_top", "cut_sandstone": ("sandstone_top", "sandstone_smooth", "sandstone_bottom"),
        "red_sandstone": ("red_sandstone_top", "red_sandstone_normal", "red_sandstone_bottom"),
        "chiseled_red_sandstone": ("red_sandstone_top", "red_sandstone_carved", "red_sandstone_bottom"),
        "smooth_red_sandstone": "red_sandstone_top",
        "cut_red_sandstone": ("red_sandstone_top", "red_sandstone_smooth", "red_sandstone_bottom"),
        "quartz_block": ("quartz_block_top", "quartz_block_side", "quartz_block_bottom"),
        "chiseled_quartz_block": ("quartz_block_chiseled_top", "quartz_block_chiseled", "quartz_block_chiseled_top"),
        "quartz_pillar": ("quartz_block_lines_top", "quartz_block_lines", "quartz_block_lines_top"),
        "smooth_quartz": "quartz_block_top", "purpur_block": "purpur_block",
        "purpur_pillar": ("purpur_pillar_top", "purpur_pillar", "purpur_pillar_top"),
        "iron_block": "iron_block", "gold_block": "gold_block", "diamond_block": "diamond_block",
        "emerald_block": "emerald_block", "lapis_block": "lapis_block", "coal_block": "coal_block",
        "copper_block": "copper_block", "redstone_block": "redstone_block", "redstone_lamp": "redstone_lamp_off",
        "coal_ore": "coal_ore", "iron_ore": "iron_ore", "gold_ore": "gold_ore", "diamond_ore": "diamond_ore",
        "emerald_ore": "emerald_ore", "lapis_ore": "lapis_ore", "redstone_ore": "redstone_ore",
        "copper_ore": "copper_ore", "ladder": "ladder", "torch": "torch_on", "wall_torch": "torch_on",
        "redstone_torch": "redstone_torch_on", "iron_bars": "iron_bars", "iron_trapdoor": "iron_trapdoor",
        "cobweb": "web", "terracotta": "hardened_clay",
    }
    for modern, old in WOODS.items():
        t[f"{modern}_planks"] = f"planks_{old}"
        for log in (f"{modern}_log", f"{modern}_wood", f"stripped_{modern}_log", f"stripped_{modern}_wood"):
            t[log] = (f"log_{old}_top", f"log_{old}", f"log_{old}_top")
        t[f"{modern}_leaves"] = f"leaves_{old}_opaque"
        t[f"{modern}_trapdoor"] = "trapdoor"
    for modern, old in DOORS.items():
        t[f"{modern}_door"] = f"door_{old}_lower"
    for c in COLORS:
        old = OLD_COLOR.get(c, c)
        t[f"{c}_wool"] = f"wool_colored_{old}"
        t[f"{c}_terracotta"] = f"hardened_clay_stained_{old}"
        t[f"{c}_stained_glass"] = f"glass_{old}"
        t[f"{c}_stained_glass_pane"] = f"glass_{old}"
    return {k: (v if isinstance(v, tuple) else (v, v, v)) for k, v in t.items()}


def luminance_tint(img: Image.Image, target: tuple) -> Image.Image:
    """Recolor a saturated tile to `target`, keeping its light/dark pattern (mean luminance = target)."""
    img = img.convert("RGBA")
    lum = [0.299 * r + 0.587 * g + 0.114 * b for r, g, b, a in img.getdata() if a]
    mean = (sum(lum) / len(lum)) or 1
    out = []
    for r, g, b, a in img.getdata():
        k = (0.299 * r + 0.587 * g + 0.114 * b) / mean
        out.append(tuple(min(255, int(c * k)) for c in target) + (a,))
    res = Image.new("RGBA", img.size)
    res.putdata(out)
    return res


def load_tiles(src: Path, names: set) -> dict:
    tiles = {}
    for n in sorted(names):
        f = src / "textures" / "blocks" / f"{n}.png"
        if f.exists():
            tiles[n] = Image.open(f).convert("RGBA")
    # Biome-tinted blocks: the source tiles are saturated green / gray overlay.
    if "grass_top" in tiles:
        tiles["grass_top"] = luminance_tint(tiles["grass_top"], GRASS)
    if "grass_side" in tiles:
        base = tiles["grass_side"].copy()
        overlay = src / "textures" / "blocks" / "grass_side_overlay.png"
        if overlay.exists():
            ov = Image.open(overlay).convert("RGBA")
            base.alpha_composite(luminance_tint(ov, GRASS))
        tiles["grass_side"] = base
    for n in list(tiles):
        if n.startswith("leaves_"):
            tiles[n] = luminance_tint(tiles[n], FOLIAGE)
    return tiles


def main() -> None:
    src = Path(sys.argv[1])
    out = Path(sys.argv[2] if len(sys.argv) > 2 else "textures")
    blocks = table()
    needed = {n for faces in blocks.values() for n in faces}
    tiles = load_tiles(src, needed)
    missing = sorted(needed - set(tiles))
    if missing:
        print("missing tiles (their blocks fall back to flat color):", ", ".join(missing))
    order = sorted(tiles)
    index = {n: i for i, n in enumerate(order)}
    cols = 16
    rows = -(-len(order) // cols)
    atlas = Image.new("RGBA", (cols * TILE, rows * TILE))
    for n, i in index.items():
        atlas.paste(tiles[n], ((i % cols) * TILE, (i // cols) * TILE))
    out.mkdir(parents=True, exist_ok=True)
    atlas.save(out / "atlas.png", optimize=True)
    usable = {name: [index[f] for f in faces] for name, faces in blocks.items()
              if all(f in index for f in faces)}
    (out / "atlas.json").write_text(
        json.dumps({"tile": TILE, "cols": cols, "rows": rows, "blocks": usable}, separators=(",", ":")),
        encoding="utf-8")
    print(f"{len(order)} tiles, {len(usable)} block names -> {out}")


if __name__ == "__main__":
    main()
