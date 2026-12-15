// Playground 3D viewer: one InstancedMesh per block type, orbit controls, block picking.
// Loaded on demand by playground.js; the "three" import map lives in playground.html.
// Textures: Pixel Perfection CE by XSSheep and contributors, CC BY-SA 4.0 (see textures/), packed by tools/build_atlas.py.
// Blocks without a tile keep a flat color.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { parseKey, shapeBoxes } from "./shapes.js?v=ef9fe36d";

// First keyword found in the block name wins, so put specific words before generic ones.
const COLORS = [
  ["water", 0x3f76e4], ["lava", 0xe8590c], ["glass", 0xa8d8ea], ["ice", 0x9ec9ff],
  ["leaves", 0x3a7d2c], ["grass", 0x5d9b3a], ["moss", 0x5a7a2e], ["dirt", 0x8a5a36],
  ["sandstone", 0xd9c98d], ["sand", 0xe0d6a0], ["gravel", 0x8c8582], ["snow", 0xf4f8f8],
  ["deepslate", 0x4a4a52], ["cobble", 0x7d7d7d], ["stone_brick", 0x7b7b7b], ["stone", 0x8f8f8f],
  ["andesite", 0x888888], ["diorite", 0xc9c9c9], ["granite", 0x9a6b5a], ["brick", 0x9a5240],
  ["spruce", 0x6b4a2b], ["birch", 0xd6c88f], ["jungle", 0xa9774b], ["acacia", 0xba6a3c],
  ["dark_oak", 0x432a14], ["cherry", 0xe4a8b8], ["mangrove", 0x7a3b3b], ["oak", 0xb8945f],
  ["planks", 0xb8945f], ["log", 0x6e5030], ["wood", 0x6e5030], ["wool", 0xe6e6e6],
  ["concrete", 0xb0b0b0], ["terracotta", 0xa5593d], ["quartz", 0xece6df], ["iron", 0xd8d8d8],
  ["gold", 0xf2c94c], ["copper", 0xc0704a], ["obsidian", 0x1b1230], ["torch", 0xffc83d],
  ["lantern", 0xffc83d], ["ladder", 0x8d6b3c], ["door", 0x8d6b3c], ["fence", 0x9a7a4a],
  ["bookshelf", 0x7a5a36], ["glowstone", 0xf0d27a], ["netherrack", 0x7a2f2f],
];
const COLOR_FALLBACK_SATURATION = 0.45;

export function colorFor(name) {
  for (const [key, hex] of COLORS) if (name.includes(key)) return hex;
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return new THREE.Color().setHSL((h % 360) / 360, COLOR_FALLBACK_SATURATION, 0.55).getHex();
}

// Stairs, slabs and friends borrow the texture of the full block they are made of.
const VARIANT = /_(stairs|slab|wall|fence_gate|fence|pressure_plate|button|wall_sign|sign|carpet)$/;

function atlasFaces(atlas, name) {
  const direct = atlas.blocks[name];
  if (direct) return direct;
  const base = name.replace(VARIANT, "");
  for (const key of [base, `${base}_planks`, `${base}s`, `${base}_block`, `${base}_wool`]) {
    if (atlas.blocks[key]) return atlas.blocks[key];
  }
  return null;
}

const FULL_CELL = [{ min: [0, 0, 0], max: [1, 1, 1] }];

// One BoxGeometry per box, centered on the cell. With an atlas, each face samples the part of its tile
// that matches where it sits in the cell, so a stair step shows a slice of the texture, not a squashed copy.
function shapeGeometry(atlas, faces, boxes) {
  const parts = boxes.map(({ min, max }) => {
    const g = new THREE.BoxGeometry(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
    g.translate((min[0] + max[0]) / 2 - 0.5, (min[1] + max[1]) / 2 - 0.5, (min[2] + max[2]) / 2 - 0.5);
    return g;
  });
  const geo = parts.length === 1 ? parts[0] : mergeGeometries(parts);
  if (!faces) return geo;
  const pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv;
  const w = atlas.cols * atlas.tile, h = atlas.rows * atlas.tile;
  const [top, side, bottom] = faces;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v)); // half a texel keeps neighbouring tiles from bleeding in
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i) + 0.5, py = pos.getY(i) + 0.5, pz = pos.getZ(i) + 0.5;
    const nx = nor.getX(i), ny = nor.getY(i), nz = nor.getZ(i);
    let tile = side, u, v = py;
    if (ny > 0.5) { tile = top; u = px; v = 1 - pz; }
    else if (ny < -0.5) { tile = bottom; u = px; v = pz; }
    else if (nx > 0.5) u = 1 - pz;
    else if (nx < -0.5) u = pz;
    else if (nz > 0.5) u = px;
    else u = 1 - px;
    const x0 = (tile % atlas.cols) * atlas.tile, y0 = Math.floor(tile / atlas.cols) * atlas.tile;
    uv.setXY(i,
      clamp(x0 + u * atlas.tile, x0 + 0.5, x0 + atlas.tile - 0.5) / w,
      1 - clamp(y0 + (1 - v) * atlas.tile, y0 + 0.5, y0 + atlas.tile - 0.5) / h);
  }
  return geo;
}

// The atlas is optional: if it fails to load the viewer still works with flat colors.
async function loadAtlas() {
  try {
    const base = new URL("./textures/", import.meta.url);
    const [meta, texture] = await Promise.all([
      fetch(new URL("atlas.json?v=50d01809", base)).then((r) => r.json()),
      new THREE.TextureLoader().loadAsync(new URL("atlas.png?v=287f0dcb", base).href),
    ]);
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
    texture.colorSpace = THREE.SRGBColorSpace;
    return { ...meta, texture };
  } catch (e) {
    return null;
  }
}

export async function createViewer(canvas, onPick) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); // throws without WebGL
  const css = getComputedStyle(document.documentElement);
  const bg = css.getPropertyValue("--bg").trim() || "#0c0d0e";
  const accent = css.getPropertyValue("--accent").trim() || "#d97742";

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(bg);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x666677, 2.3));
  const sun = new THREE.DirectionalLight(0xffffff, 1.9);
  sun.position.set(0.6, 1, 0.4);
  scene.add(sun);

  const defaultAtlas = await loadAtlas();
  let atlas = defaultAtlas;
  let customTexture = null;

  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 2000);
  const controls = new OrbitControls(camera, canvas);
  const grid = new THREE.GridHelper(1, 1, 0x555555, 0x2a2a2a);
  scene.add(grid);

  let meshes = [];
  let shell = null;
  let outlines = [];
  let raf = 0;

  const draw = () => { raf = 0; renderer.render(scene, camera); };
  const redraw = () => { if (!raf) raf = requestAnimationFrame(draw); };
  controls.addEventListener("change", redraw);

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    redraw();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);

  function clearMeshes() {
    meshes.forEach((m) => {
      scene.remove(m);
      m.material.dispose();
      if (m.geometry !== box) m.geometry.dispose();
      m.dispose();
    });
    meshes = [];
  }

  function frame(box) {
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const radius = Math.max(size.x, size.y, size.z, 4) * 0.5;
    const dist = radius / Math.tan((camera.fov * Math.PI) / 360) * 1.3;
    camera.position.copy(center).add(new THREE.Vector3(1, 0.8, 1.2).normalize().multiplyScalar(dist));
    controls.target.copy(center);
    camera.near = dist / 100;
    camera.far = dist * 20;
    camera.updateProjectionMatrix();
    controls.update();
  }

  const box = new THREE.BoxGeometry(1, 1, 1);
  function load(data, keepCamera = false) {
    clearMeshes();
    setSelection([]);
    shell = data;
    const byType = data.palette.map(() => []);
    const bounds = new THREE.Box3();
    for (const b of data.blocks) {
      byType[b[3]].push(b);
      bounds.expandByPoint(new THREE.Vector3(b[0], b[1], b[2]));
      bounds.expandByPoint(new THREE.Vector3(b[0] + 1, b[1] + 1, b[2] + 1));
    }
    const m4 = new THREE.Matrix4();
    byType.forEach((list, i) => {
      const key = data.palette[i];
      const name = parseKey(key).name;
      const faces = atlas && atlasFaces(atlas, name);
      const boxes = shapeBoxes(key);
      const mat = faces
        ? new THREE.MeshLambertMaterial({ map: atlas.texture, alphaTest: 0.5 })
        : new THREE.MeshLambertMaterial({ color: colorFor(name) });
      const mesh = new THREE.InstancedMesh(faces || boxes ? shapeGeometry(atlas, faces, boxes || FULL_CELL) : box, mat, list.length);
      list.forEach((b, k) => mesh.setMatrixAt(k, m4.makeTranslation(b[0] + 0.5, b[1] + 0.5, b[2] + 0.5)));
      mesh.userData.list = list;
      mesh.instanceMatrix.needsUpdate = true;
      scene.add(mesh);
      meshes.push(mesh);
    });
    const size = bounds.getSize(new THREE.Vector3());
    const span = Math.max(size.x, size.z, 1);
    grid.scale.setScalar(span * 3);
    grid.position.set((bounds.min.x + bounds.max.x) / 2, bounds.min.y, (bounds.min.z + bounds.max.z) / 2);
    if (!keepCamera) frame(bounds);
    resize();
    redraw();
  }

  // `pack` is { canvas, meta } from packs.buildAtlas, or null for the bundled atlas. Camera and picks stay put.
  function setPack(pack) {
    if (customTexture) customTexture.dispose();
    customTexture = null;
    atlas = defaultAtlas;
    if (pack) {
      customTexture = new THREE.CanvasTexture(pack.canvas);
      customTexture.magFilter = THREE.NearestFilter;
      customTexture.minFilter = THREE.NearestFilter;
      customTexture.generateMipmaps = false;
      customTexture.colorSpace = THREE.SRGBColorSpace;
      atlas = { ...pack.meta, texture: customTexture };
    }
    if (shell) load(shell, true);
  }

  function setSelection(blocks) {
    outlines.forEach((o) => { scene.remove(o); o.geometry.dispose(); o.material.dispose(); });
    const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.04, 1.04, 1.04));
    outlines = blocks.map((b) => {
      const line = new THREE.LineSegments(edges.clone(), new THREE.LineBasicMaterial({ color: accent }));
      line.position.set(b.x + 0.5, b.y + 0.5, b.z + 0.5);
      scene.add(line);
      return line;
    });
    edges.dispose();
    redraw();
  }

  // A click is a press and release that barely moved; anything else is an orbit drag.
  let down = null;
  const ray = new THREE.Raycaster();
  canvas.addEventListener("pointerdown", (e) => { down = [e.clientX, e.clientY]; });
  canvas.addEventListener("pointerup", (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return;
    down = null;
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1,
      -((e.clientY - r.top) / r.height) * 2 + 1), camera);
    const hit = ray.intersectObjects(meshes, false)[0];
    if (!hit) return onPick(null);
    const [x, y, z, i] = hit.object.userData.list[hit.instanceId];
    onPick({ name: parseKey(shell.palette[i]).name, x, y, z });
  });

  function dispose() {
    ro.disconnect();
    cancelAnimationFrame(raf);
    clearMeshes();
    setSelection([]);
    if (customTexture) customTexture.dispose();
    controls.dispose();
    renderer.dispose();
  }

  return { load, setSelection, setPack, dispose };
}
