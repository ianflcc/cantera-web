// "Use my textures": builds the viewer atlas from a resource pack zip or a client.jar, entirely in the browser.
// Mirrors tools/build_atlas.py (same file-name rules, tints and 16 px tiles); tests/fixtures/derive_blocks.json pins both.
// Nothing is uploaded: the bytes only go through fflate and a canvas.
const TILE = 16;
const COLS = 16;
const MAX_BYTES = 60 * 1024 * 1024;
const FFLATE = "https://cdn.jsdelivr.net/npm/fflate@0.8.2/esm/browser.js";
const BLOCK_DIR = "assets/minecraft/textures/block/";
const GRASS = [112, 178, 72];
const WATER = [63, 118, 228];
const FOLIAGE = { spruce: [70, 120, 72], birch: [110, 160, 70] };
const FOLIAGE_DEFAULT = [78, 150, 48];
const SKIP = /(\d+$|_overlay$|^destroy_stage|^fire_|^debug|^structure_block|_powder$|^kelp|^sea_pickle)/;
const FACE_SUFFIX = /_(top|side|bottom|end|front|back)$/;
const WOODS = ["oak", "spruce", "birch", "jungle", "acacia", "dark_oak"];
const OVERRIDES = {
  bookshelf: ["oak_planks", "bookshelf", "oak_planks"],
  crafting_table: ["crafting_table_top", "crafting_table_side", "oak_planks"],
  grass_block: ["grass_block_top", "grass_block_side", "dirt"],
  podzol: ["podzol_top", "podzol_side", "dirt"],
  mycelium: ["mycelium_top", "mycelium_side", "dirt"],
  grass_path: ["grass_path_top", "grass_path_side", "dirt"],
  dirt_path: ["dirt_path_top", "dirt_path_side", "dirt"],
  farmland: ["farmland", "dirt", "dirt"],
  glass_pane: ["glass", "glass", "glass"],
  snow_block: ["snow", "snow", "snow"],
  wall_torch: ["torch", "torch", "torch"],
  water: ["water_still", "water_still", "water_still"],
  lava: ["lava_still", "lava_still", "lava_still"],
};

export class PackError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code; // "not-zip" | "no-block-textures" | "too-big"
  }
}

/** block name -> [top, side, bottom] texture stems, from the pack's file names. */
export function deriveBlocks(stems) {
  stems = new Set(stems);
  const bases = new Set([...stems].map((s) => s.replace(FACE_SUFFIX, "")));
  for (const s of stems) bases.add(s);
  const blocks = {};
  for (const n of [...bases].sort()) {
    const pick = (...cs) => cs.find((c) => c && stems.has(c)) ?? null;
    let top = pick(`${n}_top`, `${n}_end`, n);
    let side = pick(`${n}_side`, n);
    let bottom = pick(`${n}_bottom`, `${n}_end`, top);
    if (n.endsWith("_door") && stems.has(`${n}_bottom`)) top = side = bottom = `${n}_bottom`;
    const face = top || side || bottom;
    if (face) blocks[n] = [top || face, side || face, bottom || face];
  }
  for (const w of WOODS) {
    for (const pre of ["", "stripped_"]) {
      const log = `${pre}${w}_log`;
      if (stems.has(log)) blocks[`${pre}${w}_wood`] = [log, log, log];
    }
  }
  for (const [n, faces] of Object.entries(OVERRIDES)) if (faces.every((f) => stems.has(f))) blocks[n] = faces;
  for (const s of stems) {
    if (s.endsWith("_stained_glass")) blocks[`${s}_pane`] = [s, s, s];
  }
  const out = {};
  for (const [n, f] of Object.entries(blocks)) if (!SKIP.test(n)) out[n] = f;
  return out;
}

// Recolor to `target` keeping the light/dark pattern (the tile's mean luminance becomes `target`).
function tint(data, target) {
  const px = data.data, lum = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
  let sum = 0, n = 0;
  for (let i = 0; i < px.length; i += 4) if (px[i + 3]) { sum += lum(px[i], px[i + 1], px[i + 2]); n++; }
  const mean = (n ? sum / n : 1) || 1;
  for (let i = 0; i < px.length; i += 4) {
    const k = lum(px[i], px[i + 1], px[i + 2]) / mean;
    for (let c = 0; c < 3; c++) px[i + c] = Math.min(255, Math.floor(target[c] * k));
  }
  return data;
}

async function loadUnzip() {
  const { unzipSync } = await import(FFLATE);
  return (bytes, filter) => unzipSync(bytes, { filter });
}

// A tile as 16x16 ImageData: animated strips keep their first frame, bigger packs are scaled down (nearest).
async function readTile(png) {
  const img = await createImageBitmap(new Blob([png], { type: "image/png" }));
  const c = new OffscreenCanvas(TILE, TILE);
  const g = c.getContext("2d", { willReadFrequently: true });
  g.imageSmoothingEnabled = false;
  g.drawImage(img, 0, 0, img.width, img.width, 0, 0, TILE, TILE);
  img.close();
  return g.getImageData(0, 0, TILE, TILE);
}

/** bytes of a zip or jar -> { canvas, meta } where meta is the atlas.json shape ({tile, cols, rows, blocks}). */
export async function buildAtlas(bytes, { unzip } = {}) {
  if (bytes.byteLength > MAX_BYTES) throw new PackError("too-big", "File over 60 MB");
  const view = new Uint8Array(bytes);
  if (view[0] !== 0x50 || view[1] !== 0x4b) throw new PackError("not-zip", "Not a zip file");
  let files;
  try {
    files = (unzip || (await loadUnzip()))(view, (f) => f.name.startsWith(BLOCK_DIR) && f.name.endsWith(".png") && !f.name.slice(BLOCK_DIR.length).includes("/"));
  } catch (e) {
    throw new PackError("not-zip", String(e && e.message || e));
  }
  const png = {};
  for (const [name, data] of Object.entries(files)) {
    if (name.startsWith(BLOCK_DIR) && name.endsWith(".png")) png[name.slice(BLOCK_DIR.length, -4)] = data;
  }
  const stems = new Set(Object.keys(png));
  if (!stems.size) throw new PackError("no-block-textures", "No assets/minecraft/textures/block in the file");
  const blocks = deriveBlocks(stems);
  const order = [...new Set(Object.values(blocks).flat())].sort();
  const tiles = {};
  for (const s of order) tiles[s] = await readTile(png[s]);
  for (const s of order) {
    if (s === "grass_block_top") tint(tiles[s], GRASS);
    else if (s.endsWith("_leaves")) tint(tiles[s], FOLIAGE[s.slice(0, -"_leaves".length)] || FOLIAGE_DEFAULT);
    else if (s === "water_still") tint(tiles[s], WATER);
  }
  if (tiles.grass_block_side && png.grass_block_side_overlay) {
    const over = tint(await readTile(png.grass_block_side_overlay), GRASS);
    const c = new OffscreenCanvas(TILE, TILE), g = c.getContext("2d", { willReadFrequently: true });
    g.putImageData(tiles.grass_block_side, 0, 0);
    const top = new OffscreenCanvas(TILE, TILE);
    top.getContext("2d").putImageData(over, 0, 0);
    g.drawImage(top, 0, 0);
    tiles.grass_block_side = g.getImageData(0, 0, TILE, TILE);
  }
  const rows = Math.ceil(order.length / COLS);
  const canvas = new OffscreenCanvas(COLS * TILE, rows * TILE);
  const g = canvas.getContext("2d");
  const index = {};
  order.forEach((s, i) => {
    index[s] = i;
    g.putImageData(tiles[s], (i % COLS) * TILE, Math.floor(i / COLS) * TILE);
  });
  const mapped = {};
  for (const [n, faces] of Object.entries(blocks)) mapped[n] = faces.map((f) => index[f]);
  return { canvas, meta: { tile: TILE, cols: COLS, rows, blocks: mapped } };
}
