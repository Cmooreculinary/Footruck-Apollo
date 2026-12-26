import assert from "node:assert/strict";
import test from "node:test";
import { PAINT_CATALOG, PAINT_CATALOG_PANELS, getPaintForTruck, getPaintIdByHex } from "../config/paintCatalog.js";

test("every truck in the paint picture has 30 swatches and no repeated names", () => {
  for (const truck of Object.keys(PAINT_CATALOG_PANELS)) {
    const paints = PAINT_CATALOG.map(({ id }) => getPaintForTruck(id, truck));
    assert.equal(new Set(paints.map((paint) => paint.name)).size, 30, truck);
    for (const paint of paints) assert.match(paint.swatch, /^#[0-9A-F]{6}$/, `${truck} ${paint.id}`);
  }
});

test("paint names follow the picture, and older saved designs still find their paint", () => {
  assert.equal(getPaintForTruck(2, "truck_01").name, "Brick Red");
  assert.equal(getPaintForTruck(2, "a_truck_with_no_picture").name, "Fire Orange");
  for (const paint of PAINT_CATALOG) assert.equal(getPaintIdByHex(getPaintForTruck(paint.id, "truck_01").hex), paint.id);
});
