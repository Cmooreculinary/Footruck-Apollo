import test from "node:test";
import assert from "node:assert/strict";
import { arrangeKitchen, canArrange, mess } from "./arrangeKitchen.mjs";
import { addPiece, checkKitchen, crowded, findUncoveredHeat, unreachable, whyNot, rectFor, isDrawn } from "./kitchenGeometry.mjs";

const luck = (seed = 7) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const build = (ids, interior) => ids.reduce((items, id) => addPiece(items, id, interior).items || items, []);
const piece = (equipmentId, x, y, more) => ({ id: `${equipmentId}@${x},${y}`, equipmentId, x, y, rotation: 0, place: null, ...more });
const fixes = (items, interior) => checkKitchen(items, interior).filter(({ level }) => level === "fix").map(({ text }) => text);
const quick = (random = luck()) => ({ time: 20_000, tries: 150, random });

test("a jumbled small kitchen gets room to stand and walk", async () => {
  const compact = { width: 120, depth: 70 };
  const jumbled = build(["range_4burner", "sink_hand", "sink_3comp", "table_48", "table_36"], compact);
  assert.ok(crowded(jumbled, compact).length + unreachable(jumbled, compact).length > 0);
  const items = await arrangeKitchen(jumbled, compact, true, quick());
  assert.deepEqual(items.map(({ id }) => id), jumbled.map(({ id }) => id)); // the same pieces, in the same order
  assert.deepEqual([crowded(items, compact), unreachable(items, compact)], [[], []]);
  for (const item of items) assert.equal(whyNot(item, rectFor(item), items, compact), null);
  assert.equal(canArrange(checkKitchen(items, compact), items), false);
});

test("the cooking ends up under the hood that is there", async () => {
  const van = { width: 168, depth: 84 };
  const items = [piece("hood_6ft_deep", 90, 0), piece("range_4burner", 0, 50), piece("fryer_single", 60, 50), piece("table_36", 90, 0)];
  assert.equal(findUncoveredHeat(items).length, 2);
  assert.equal(findUncoveredHeat(await arrangeKitchen(items, van, true, quick())).length, 0);
});

test("a piece that found no spot is fitted in, or the plan stays as it was", async () => {
  const van = { width: 120, depth: 84 };
  // Two tables adrift in the middle leave no spot for the fridge.
  const adrift = [piece("table_48", 20, 30), piece("table_48", 70, 32), piece("sink_3comp", 0, 0)];
  const items = await arrangeKitchen([...adrift, piece("reach_in_fridge", 0, 0, { place: "aside" })], van, true, quick());
  assert.equal(items.every((item) => !item.place), true);
  const tiny = { width: 48, depth: 48 };
  const full = [piece("range_6burner", 0, 0), piece("reach_in_fridge", 0, 0, { place: "aside" })];
  assert.equal(await arrangeKitchen(full, tiny, true, { ...quick(), tries: 20 }), full);
});

test("it never makes a plan worse, loses a piece or moves what hangs outside", async () => {
  const sizes = [[96, 60], [120, 70], [144, 78], [192, 96], [78, 55]];
  const ids = ["griddle_36", "table_36", "hood_6ft_deep", "sink_3comp", "sink_hand", "reach_in_fridge", "fryer_single", "water_tank_30"];
  for (const [width, depth] of sizes) {
    const before = build(ids, { width, depth });
    before.push(piece("waste_tank_42", 0, 0, { place: "outside" }), piece("first_aid", 0, 0));
    const after = await arrangeKitchen(before, { width, depth }, true, { ...quick(luck(width)), tries: 12 });
    assert.ok(mess(after, { width, depth }) <= mess(before, { width, depth }), `${width} x ${depth}`);
    assert.deepEqual(after.map(({ id }) => id), before.map(({ id }) => id));
    assert.deepEqual(after.slice(-2), before.slice(-2));
    assert.deepEqual(after.filter(isDrawn).map((item) => whyNot(item, rectFor(item), after, { width, depth })).filter(Boolean), []);
  }
});

test("nothing is moved, and nothing offered, when moving cannot help", async () => {
  const van = { width: 168, depth: 84 };
  const fine = build(["sink_hand", "table_48"], van);
  assert.equal(await arrangeKitchen(fine, van), fine);
  assert.equal(canArrange(checkKitchen(fine, van), fine), false);
  const bare = build(["griddle_24"], van); // needs a stand and a hood: both are still to buy
  assert.equal(fixes(bare, van).length, 2);
  assert.equal(canArrange(checkKitchen(bare, van), bare), false);
  assert.equal(mess(bare, van), 0);
});
