import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { EQUIPMENT, equipmentById } from "../config/equipment.js";
import {
  addItem, fromBatch, missingMusts, rangeText, removeItem, restoreItems, setQuantity, swappedBy, toBatch, totalOf, withKitchen,
} from "../components/showroom/list.mjs";
import { termsFor } from "../components/showroom/terms.mjs";
import { buildEquipmentListPdf } from "./pdf/equipmentListPdf.js";

const file = (path) => fileURLToPath(new URL(`../../${path}`, import.meta.url));
const source = (path) => readFileSync(file(path), "utf8");

test("one truck or trailer at a time; everything else has a quantity", () => {
  let list = addItem(addItem([], "ch-1"), "sink_hand");
  assert.deepEqual(swappedBy(list, "ch-7").map((entry) => entry.id), ["ch-1"]);
  list = setQuantity(addItem(list, "ch-7"), "sink_hand", 3);
  assert.deepEqual(list, [{ id: "sink_hand", quantity: 3 }, { id: "ch-7", quantity: 1 }]);
  assert.equal(setQuantity(list, "ch-7", 4)[1].quantity, 1);
  assert.equal(totalOf(list), 3 * equipmentById("sink_hand").price + equipmentById("ch-7").price);
});

test("the saved shape keeps ids and quantities, and old builds open", () => {
  const list = [{ id: "griddle_36", quantity: 2 }, { id: "fire_ext", quantity: 1 }];
  const batch = toBatch(list);
  assert.equal(batch.recipe_name, "Equipment Build");
  assert.equal(batch.total_batch_cost, totalOf(list));
  assert.deepEqual(fromBatch(batch), list);
  // Saved before quantities, with older ids.
  assert.deepEqual(fromBatch({ ingredients: [{ id: "ck-2" }, { id: "pl-1" }, { id: "gone" }] }),
    [{ id: "griddle_24", quantity: 1 }, { id: "sink_3comp", quantity: 1 }]);
  assert.deepEqual(toBatch([]).ingredients, []);
});

test("undo puts things back where they were and keeps what was added since", () => {
  const list = [{ id: "fire_ext", quantity: 1 }, { id: "sink_hand", quantity: 2 }];
  const after = addItem(removeItem(list, "fire_ext"), "microwave");
  assert.deepEqual(restoreItems(after, [[list[0], 0]]).map((entry) => entry.id), ["fire_ext", "sink_hand", "microwave"]);
});

test("what is missing, price ranges and trade words", () => {
  assert.equal(missingMusts([]).length, 10);
  assert.equal(missingMusts([{ id: "sink_hand", quantity: 1 }]).length, 9);
  assert.equal(rangeText({ price: 550, low: 549, high: 549 }), "");
  assert.equal(rangeText({ price: 1100, low: 820, high: 1410 }), "most run $820 to $1,410");
  assert.deepEqual(termsFor(equipmentById("fire_ext")), ["Class K"]);
  assert.ok(termsFor(equipmentById("griddle_36"), true).includes("BTU"));
});

test("the list prints", async () => {
  const font = (name) => readFileSync(file(`public/fonts/NotoSans-${name}.subset.ttf`)).toString("base64");
  const doc = await buildEquipmentListPdf(EQUIPMENT.slice(0, 40).map(({ id }) => ({ id, quantity: 2 })), { fonts: { regular: font("Regular"), bold: font("Bold") } });
  assert.ok(doc.finish().getNumberOfPages() >= 2);
});

test("every piece has its own drawing or photo, and the showroom sells only the checked list", () => {
  const art = source("src/components/showroom/Art.jsx");
  for (const item of EQUIPMENT) {
    if (item.photo) assert.ok(existsSync(file(`public${item.photo}`)));
    else assert.match(art, new RegExp(`\\n  ${item.art}: `), `${item.art} has no drawing.`);
  }
  const page = source("src/pages/KitchenOutfitter.jsx");
  assert.equal(/PRODUCTS|price:\s*\d/.test(page), false);
  assert.ok(page.includes("<PageShell path=\"/kitchen-outfitter\""));
});

test("the kitchen's pieces can be put on the list, each as often as it stands there", () => {
  const placed = ["sink_hand", "table_48", "table_48", "not-a-piece"].map((equipmentId) => ({ equipmentId }));
  const list = [{ id: "table_48", quantity: 1 }, { id: "sw-7", quantity: 3 }];
  const { list: next, added } = withKitchen(list, placed);
  assert.equal(added, 2);
  assert.deepEqual(next, [{ id: "table_48", quantity: 2 }, { id: "sw-7", quantity: 3 }, { id: "sink_hand", quantity: 1 }]);
  assert.deepEqual(withKitchen(next, placed), { list: next, added: 0 });
  assert.deepEqual(withKitchen([], undefined), { list: [], added: 0 });
});
