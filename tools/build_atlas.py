"""Builds textures/atlas.png + textures/atlas.json for the playground viewer.

Source: Pixel Perfection Community Edition (XSSheep + contributors), CC BY-SA 4.0:
https://github.com/Athemis/PixelPerfectionCE  (release zip, unpacked)

    python tools/build_atlas.py <unpacked pack dir> [out_dir=textures]

Needs Pillow. `atlas.json`: {"tile": 16, "cols": C, "rows": R, "blocks": {name: [top, side, bottom]}}
where each face is a tile index into the atlas (row-major, 16 px tiles). Block names are the modern
ones (`stone_bricks`, `white_concrete`); the viewer maps stairs, slabs, walls... onto them.
"""
import json
import re
import sys
from pathlib import Path

from PIL import Image

TILE = 16
GRASS = (112, 178, 72)
WATER = (63, 118, 228)
FOLIAGE = {"spruce": (70, 120, 72), "birch": (110, 160, 70)}
FOLIAGE_DEFAULT = (78, 150, 48)
SKIP = re.compile(r"(\d+$|_overlay$|^destroy_stage|^fire_|^debug|^structure_block|_powder$|^kelp|^sea_pickle)")
FACE_SUFFIX = re.compile(r"_(top|side|bottom|end|front|back)$")
WOODS = ("oak", "spruce", "birch", "jungle", "acacia", "dark_oak")

# Blocks whose textured faces are not derivable from the file names.
OVERRIDES = {
    "bookshelf": ("oak_planks", "bookshelf", "oak_planks"),
    "crafting_table": ("crafting_table_top", "crafting_table_side", "oak_planks"),
    "grass_block": ("grass_block_top", "grass_block_side", "dirt"),
    "podzol": ("podzol_top", "podzol_side", "dirt"),
    "mycelium": ("mycelium_top", "mycelium_side", "dirt"),
    "grass_path": ("grass_path_top", "grass_path_side", "dirt"),
    "dirt_path": ("dirt_path_top", "dirt_path_side", "dirt"),
    "farmland": ("farmland", "dirt", "dirt"),
    "glass_pane": ("glass",) * 3,
    "snow_block": ("snow",) * 3,
    "wall_torch": ("torch",) * 3,
    "water": ("water_still",) * 3,
    "lava": ("lava_still",) * 3,
}


def tint(img: Image.Image, target: tuple) -> Image.Image:
    """Recolor to `target` keeping the light/dark pattern (the tile's mean luminance becomes `target`)."""
    img = img.convert("RGBA")
    px = list(img.getdata())
    lum = [0.299 * r + 0.587 * g + 0.114 * b for r, g, b, a in px if a]
    mean = (sum(lum) / len(lum)) or 1
    out = [tuple(min(255, int(c * (0.299 * r + 0.587 * g + 0.114 * b) / mean)) for c in target) + (a,)
           for r, g, b, a in px]
    res = Image.new("RGBA", img.size)
    res.putdata(out)
    return res


def derive_blocks(stems: set) -> dict:
    """block name -> (top, side, bottom) texture stems, from the pack's file names."""
    bases = {FACE_SUFFIX.sub("", s) for s in stems} | stems
    blocks = {}
    for n in sorted(bases):
        top = next((c for c in (f"{n}_top", f"{n}_end", n) if c in stems), None)
        side = next((c for c in (f"{n}_side", n) if c in stems), None)
        bottom = next((c for c in (f"{n}_bottom", f"{n}_end", top) if c in stems), None)
        if n.endswith("_door") and f"{n}_bottom" in stems:
            top = side = bottom = f"{n}_bottom"
        face = top or side or bottom
        if face:
            blocks[n] = (top or face, side or face, bottom or face)
    for w in WOODS:  # bark on every face
        for pre in ("", "stripped_"):
            log = f"{pre}{w}_log"
            if log in stems:
                blocks[f"{pre}{w}_wood"] = (log, log, log)
    for n, faces in OVERRIDES.items():
        if all(f in stems for f in faces):
            blocks[n] = faces
    for c in [s[:-len("_stained_glass")] for s in stems if s.endswith("_stained_glass")]:
        blocks[f"{c}_stained_glass_pane"] = (f"{c}_stained_glass",) * 3
    return {n: f for n, f in blocks.items() if not SKIP.search(n)}


def load_tile(src: Path, stem: str) -> Image.Image:
    img = Image.open(src / f"{stem}.png").convert("RGBA")
    w, h = img.size
    img = img.crop((0, 0, w, w))  # animated strips: first frame
    if w != TILE:
        img = img.resize((TILE, TILE), Image.NEAREST)
    return img


def main() -> None:
    pack = Path(sys.argv[1])
    out = Path(sys.argv[2] if len(sys.argv) > 2 else "textures")
    src = pack / "assets" / "minecraft" / "textures" / "block"
    stems = {f.stem for f in src.glob("*.png")}
    blocks = derive_blocks(stems)
    needed = {t for faces in blocks.values() for t in faces}

    tiles = {s: load_tile(src, s) for s in sorted(needed)}
    # Biome-tinted tiles ship gray: recolor them like the game does.
    for s in tiles:
        if s == "grass_block_top":
            tiles[s] = tint(tiles[s], GRASS)
        elif s.endswith("_leaves"):
            tiles[s] = tint(tiles[s], FOLIAGE.get(s.removesuffix("_leaves"), FOLIAGE_DEFAULT))
        elif s == "water_still":
            tiles[s] = tint(tiles[s], WATER)
    if "grass_block_side" in tiles and (src / "grass_block_side_overlay.png").exists():
        base = tiles["grass_block_side"].copy()
        base.alpha_composite(tint(load_tile(src, "grass_block_side_overlay"), GRASS))
        tiles["grass_block_side"] = base

    order = sorted(tiles)
    index = {n: i for i, n in enumerate(order)}
    cols = 16
    rows = -(-len(order) // cols)
    atlas = Image.new("RGBA", (cols * TILE, rows * TILE))
    for n, i in index.items():
        atlas.paste(tiles[n], ((i % cols) * TILE, (i // cols) * TILE))
    out.mkdir(parents=True, exist_ok=True)
    atlas.save(out / "atlas.png", optimize=True)
    (out / "atlas.json").write_text(
        json.dumps({"tile": TILE, "cols": cols, "rows": rows,
                    "blocks": {n: [index[f] for f in faces] for n, faces in blocks.items()}},
                   separators=(",", ":")),
        encoding="utf-8")
    print(f"{len(order)} tiles, {len(blocks)} block names -> {out}")


if __name__ == "__main__":
    main()
