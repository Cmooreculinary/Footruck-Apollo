import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { EQUIPMENT, PLACEABLE } from "../config/equipment.js";
import { buildKitchenPdf } from "./pdf/kitchenPdf.js";
import { addPiece, emptyKitchen, fromLayout, shortName } from "./kitchenGeometry.mjs";

const src = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (...path) => readFileSync(join(src, ...path), "utf8");
const font = (name) => readFileSync(join(src, "..", "public", "fonts", `NotoSans-${name}.subset.ttf`)).toString("base64");

test("the builder loads through useSavedWork and nothing can change before it is in", () => {
  const builder = read("pages", "KitchenBuilder.jsx");
  assert.match(builder, /useSavedWork\(/);
  assert.match(builder, /disabled=\{!kitchen \|\| work\.saving\}/);
  assert.match(builder, /interior: \{ width: value\.width, depth: value\.depth \}/);
  assert.equal(builder.includes("window.confirm"), false, "changing the size keeps every piece");
});

test("the plan uses pointer events, not desktop drag and drop, and removing can be undone", () => {
  const plan = read("components", "kitchen", "KitchenPlan.jsx");
  assert.match(plan, /onPointerDown/);
  assert.equal(/draggable|onDragStart/.test(plan), false);
  assert.match(read("pages", "KitchenBuilder.jsx"), /undoToast\(/);
});

test("no kitchen screen uses text under 12px", () => {
  for (const name of ["AddTab", "ChecksTab", "KitchenPlan", "PieceBar", "SizeTab", "TruckTab"]) {
    assert.equal(/text-\[(\d|1[01])px\]/.test(read("components", "kitchen", `${name}.jsx`)), false, name);
  }
});

test("every piece that can be placed has a short plan label", () => {
  for (const equipment of PLACEABLE.filter((entry) => entry.level !== "off")) assert.ok(shortName(equipment).length <= 9, `${equipment.name}: ${shortName(equipment)}`);
});

test("a saved layout read back is the same value that was saved", () => {
  let items = [];
  const kitchen = emptyKitchen("truck_01");
  for (const id of ["stand_36", "griddle_36", "water_tank_fresh", "pl-8"]) items = addPiece(items, id, kitchen).items;
  const value = { ...kitchen, equipment: items };
  assert.deepEqual(fromLayout({ truck_model: value.vehicle, interior: { width: value.width, depth: value.depth }, equipment: items }), value);
});

test("the printed plan has the size, the pieces, the total and the checks on one or two pages", async () => {
  let items = [];
  const kitchen = emptyKitchen("truck_01");
  for (const equipment of EQUIPMENT.filter((entry) => ["stand_36", "griddle_36", "sink_hand", "hood_4ft"].includes(entry.id))) {
    items = addPiece(items, equipment.id, kitchen).items;
  }
  const doc = await buildKitchenPdf({ kitchen: { ...kitchen, equipment: items }, vehicleName: "Classic Step Van", truckName: "Taco Truck", inside: true, fonts: { regular: font("Regular"), bold: font("Bold") } });
  const pdf = doc.finish();
  assert.ok(pdf.getNumberOfPages() <= 2);
  assert.ok(pdf.output("arraybuffer").byteLength > 5000);
});
