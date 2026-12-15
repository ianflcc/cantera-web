// Block shapes for the playground viewer: palette key -> boxes in cell coordinates (0..1).
// The server writes keys like `oak_stairs[facing=north,half=bottom,shape=straight]` (see runner.palette_key).
// `null` means a full cube. x grows east, z grows south (north is -z), y is up.

const FACING = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] };
const SHAPES = ["straight", "inner_left", "inner_right", "outer_left", "outer_right"];

export function parseKey(key) {
  const i = key.indexOf("[");
  if (i < 0) return { name: key, states: {} };
  const states = {};
  for (const pair of key.slice(i + 1, -1).split(",")) {
    const [k, v] = pair.split("=");
    if (k) states[k] = v;
  }
  return { name: key.slice(0, i), states };
}

const box = (x0, y0, z0, x1, y1, z1) => ({ min: [x0, y0, z0], max: [x1, y1, z1] });

function slab(type = "bottom") {
  if (type === "bottom") return [box(0, 0, 0, 1, 0.5, 1)];
  if (type === "top") return [box(0, 0.5, 0, 1, 1, 1)];
  return null; // double, or unknown
}

// A quarter of the cell, given the side of each axis it sits on (-1 = low half, +1 = high half).
const quarter = (sx, sz, y0, y1) => box(sx < 0 ? 0 : 0.5, y0, sz < 0 ? 0 : 0.5, sx < 0 ? 0.5 : 1, y1, sz < 0 ? 0.5 : 1);

function stairs({ facing = "north", half = "bottom", shape = "straight" }) {
  const f = FACING[facing];
  if (!f || !SHAPES.includes(shape) || (half !== "bottom" && half !== "top")) return null;
  const [fx, fz] = f;
  const [lx, lz] = [fz, -fx]; // left when looking along `facing`
  const [y0, y1] = half === "bottom" ? [0.5, 1] : [0, 0.5]; // the step level
  const base = half === "bottom" ? box(0, 0, 0, 1, 0.5, 1) : box(0, 0.5, 0, 1, 1, 1);
  const back = box(fx < 0 ? 0 : fx > 0 ? 0.5 : 0, y0, fz < 0 ? 0 : fz > 0 ? 0.5 : 0,
    fx < 0 ? 0.5 : 1, y1, fz < 0 ? 0.5 : 1);
  // Quarter on the given side of the facing axis (back/front) and of the left axis (left/right).
  const at = (backSide, leftSide) => {
    const along = backSide ? 1 : -1, across = leftSide ? 1 : -1;
    return quarter(fx * along + lx * across, fz * along + lz * across, y0, y1);
  };
  const [kind, side] = shape.split("_");
  const left = side === "left";
  if (kind === "straight") return [base, back];
  if (kind === "outer") return [base, at(true, left)];
  return [base, back, at(false, left)]; // inner
}

export function shapeBoxes(key) {
  if (!key.includes("[")) return null; // no states: an older server, keep the cube
  const { name, states } = parseKey(key);
  if (name.endsWith("_slab")) return slab(states.type);
  if (name.endsWith("_stairs")) return stairs(states);
  return null;
}
