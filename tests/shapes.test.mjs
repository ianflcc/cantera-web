import test from "node:test";
import assert from "node:assert/strict";
import { parseKey, shapeBoxes } from "../shapes.js";

const stairs = (facing, half = "bottom", shape = "straight") => `oak_stairs[facing=${facing},half=${half},shape=${shape}]`;
const vol = (b) => b.reduce((s, { min, max }) => s + (max[0] - min[0]) * (max[1] - min[1]) * (max[2] - min[2]), 0);
const high = (boxes) => boxes.filter((b) => b.max[1] === 1 && b.min[1] === 0.5);
const covers = (boxes, x, z) => boxes.some((b) => b.min[0] <= x && x <= b.max[0] && b.min[2] <= z && z <= b.max[2]);

test("parseKey splits name and states", () => {
  assert.deepEqual(parseKey("oak_stairs[facing=north,half=top]"), { name: "oak_stairs", states: { facing: "north", half: "top" } });
  assert.deepEqual(parseKey("stone"), { name: "stone", states: {} });
});

test("slab bottom/top/double", () => {
  assert.deepEqual(shapeBoxes("stone_slab[type=bottom]"), [{ min: [0, 0, 0], max: [1, 0.5, 1] }]);
  assert.deepEqual(shapeBoxes("stone_slab[type=top]"), [{ min: [0, 0.5, 0], max: [1, 1, 1] }]);
  assert.equal(shapeBoxes("stone_slab[type=double]"), null);
});

test("keys without states (an older server) stay full cubes", () => {
  assert.equal(shapeBoxes("stone_slab"), null);
  assert.equal(shapeBoxes("oak_stairs"), null);
});

test("stairs straight: high half sits on the facing side", () => {
  const at = { north: [0.5, 0.25], south: [0.5, 0.75], east: [0.75, 0.5], west: [0.25, 0.5] };
  const opposite = { north: [0.5, 0.75], south: [0.5, 0.25], east: [0.25, 0.5], west: [0.75, 0.5] };
  for (const f of Object.keys(at)) {
    const boxes = shapeBoxes(stairs(f));
    assert.equal(vol(boxes), 0.75, f);
    assert.ok(covers(high(boxes), ...at[f]), `${f} back is high`);
    assert.ok(!covers(high(boxes), ...opposite[f]), `${f} front is low`);
  }
});

test("stairs half=top flips heights", () => {
  const boxes = shapeBoxes(stairs("north", "top"));
  assert.equal(vol(boxes), 0.75);
  assert.ok(boxes.some((b) => b.min[1] === 0.5 && b.max[1] === 1 && b.max[2] === 1)); // full-cell base on top
  assert.ok(boxes.some((b) => b.min[1] === 0 && b.max[1] === 0.5 && b.max[2] === 0.5)); // step below, back side
});

test("outer corners are one high quarter, on the left or right of facing", () => {
  const l = shapeBoxes(stairs("north", "bottom", "outer_left"));
  const r = shapeBoxes(stairs("north", "bottom", "outer_right"));
  assert.equal(vol(l), 0.5 + 0.125);
  assert.ok(covers(high(l), 0.25, 0.25) && !covers(high(l), 0.75, 0.25)); // north-west
  assert.ok(covers(high(r), 0.75, 0.25) && !covers(high(r), 0.25, 0.25)); // north-east
  const e = shapeBoxes(stairs("east", "bottom", "outer_left")); // left of east is north
  assert.ok(covers(high(e), 0.75, 0.25) && !covers(high(e), 0.75, 0.75));
});

test("inner corners are the back half plus the front quarter on that side", () => {
  const l = shapeBoxes(stairs("north", "bottom", "inner_left"));
  const r = shapeBoxes(stairs("north", "bottom", "inner_right"));
  assert.equal(vol(l), 0.5 + 0.25 + 0.125);
  assert.ok(covers(high(l), 0.25, 0.75) && !covers(high(l), 0.75, 0.75));
  assert.ok(covers(high(r), 0.75, 0.75) && !covers(high(r), 0.25, 0.75));
});

test("invalid or unknown states are a full cube", () => {
  assert.equal(shapeBoxes("oak_stairs[facing=up,half=bottom,shape=straight]"), null);
  assert.equal(shapeBoxes("oak_stairs[facing=north,half=bottom,shape=weird]"), null);
  assert.equal(shapeBoxes("stone"), null);
  assert.equal(shapeBoxes("stone_slab[type=nope]"), null);
});
