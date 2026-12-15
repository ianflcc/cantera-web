import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { deriveBlocks, buildAtlas, PackError } from "../packs.js";

const fx = JSON.parse(readFileSync(new URL("./fixtures/derive_blocks.json", import.meta.url), "utf8"));
const zipish = (n = 10) => Uint8Array.from([0x50, 0x4b, ...new Array(n).fill(0)]).buffer;
const code = async (p) => p.then(() => null, (e) => (e instanceof PackError ? e.code : e));

test("deriveBlocks matches the python fixture", () => {
  assert.deepEqual(deriveBlocks(new Set(fx.stems)), fx.blocks);
});

test("buildAtlas rejects bytes that are not a zip", async () => {
  assert.equal(await code(buildAtlas(new TextEncoder().encode("hello").buffer)), "not-zip");
});

test("buildAtlas rejects a zip without block textures", async () => {
  const unzip = () => ({ "assets/minecraft/textures/item/apple.png": new Uint8Array(1) });
  assert.equal(await code(buildAtlas(zipish(), { unzip })), "no-block-textures");
  assert.equal(await code(buildAtlas(zipish(), { unzip: () => { throw new Error("bad zip"); } })), "not-zip");
});

test("buildAtlas rejects files over 60 MB before unzipping", async () => {
  let called = false;
  const fake = { byteLength: 60 * 1024 * 1024 + 1 };
  assert.equal(await code(buildAtlas(fake, { unzip: () => { called = true; return {}; } })), "too-big");
  assert.equal(called, false);
});
