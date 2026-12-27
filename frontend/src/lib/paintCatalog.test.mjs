import assert from "node:assert/strict";
import test from "node:test";
import { PAINT_CATALOG, getPaintIdByHex, paintLayerFor, paintSheen } from "../config/paintCatalog.js";

test("the standard pack has 30 numbered paints with their own names", () => {
  assert.deepEqual(PAINT_CATALOG.map((paint) => paint.id), Array.from({ length: 30 }, (_, index) => index + 1));
  assert.equal(new Set(PAINT_CATALOG.map((paint) => paint.name)).size, 30);
  for (const paint of PAINT_CATALOG) assert.match(paint.hex, /^#[0-9A-F]{6}$/, paint.name);
});

test("a saved color finds its paint again", () => {
  for (const paint of PAINT_CATALOG) assert.equal(getPaintIdByHex(paint.hex), paint.id);
});

test("dark paints get gloss added back and light paints do not", () => {
  assert.ok(paintSheen("#16191B") > 0.1);
  assert.ok(paintSheen("#E8E7E1") < 0.01);
});

test("each vehicle has its own paint layer address", () => {
  assert.equal(paintLayerFor("open_kiosk"), "/trucks/paint/open_kiosk.webp");
});
