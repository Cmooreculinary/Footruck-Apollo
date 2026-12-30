import test from "node:test";
import assert from "node:assert/strict";

import { PLACEABLE, equipmentById, searchEquipment } from "../config/equipment.js";
import {
  addPiece, checkKitchen, crowded, feetText, findUncoveredHeat, fitToSize, floorUse, fromLayout, getEquipmentDimensions,
  listPieces, moveTo, nudge, rectFor, rectanglesOverlap, snapDrop, totalPrice, turn, unreachable, whyNot,
} from "./kitchenGeometry.mjs";

const van = { width: 168, depth: 84 };
const piece = (equipmentId, x = 0, y = 0, more = {}) => ({ id: `${equipmentId}@${x},${y}`, equipmentId, x, y, rotation: 0, place: null, ...more });
const ids = (checks) => checks.map((check) => check.id);
const build = (names, interior = van) => names.reduce((items, id) => addPiece(items, id, interior).items, []);

test("turning swaps width and depth; touching pieces do not overlap", () => {
  assert.deepEqual(getEquipmentDimensions(equipmentById("griddle_36"), 90), { width: 32, depth: 36 });
  assert.equal(rectanglesOverlap({ x: 0, y: 0, width: 36, depth: 24 }, { x: 36, y: 0, width: 12, depth: 18 }), false);
});

test("what may share a spot follows the levels", () => {
  const at = (item, others) => whyNot(item, rectFor(item), others, van);
  assert.equal(at(piece("griddle_36"), [piece("stand_36")]), null, "counter on a stand");
  assert.match(at(piece("griddle_36"), [piece("undercounter_fridge_1")]), /cannot sit on a fridge/);
  assert.equal(at(piece("microwave"), [piece("undercounter_fridge_1")]), null, "cool pieces may sit on a fridge");
  assert.match(at(piece("microwave"), [piece("fryer_single")]), /Nothing can sit on/);
  assert.equal(at(piece("water_tank_fresh"), [piece("sink_3comp")]), null, "a tank slides under an open sink");
  assert.match(at(piece("water_tank_fresh"), [piece("sandwich_prep_60")]), /no room under/);
  assert.equal(at(piece("hood_4ft"), [piece("fryer_single")]), null);
  assert.match(at(piece("hood_4ft"), [piece("shelf_wall")]), /already there/);
});

test("pieces never cross a wall", () => {
  assert.match(whyNot(piece("fire_ext", 162, 0), rectFor(piece("fire_ext", 162, 0)), [], van), /wall/);
  assert.deepEqual(snapDrop(piece("fire_ext"), 500, -20, [], van), { x: 159, y: 0 });
});

test("arrows stop flush against walls and neighbors", () => {
  const items = [piece("table_24", 0, 0), piece("table_36", 28, 0)];
  const moved = nudge(items, items[0].id, [1, 0], van);
  assert.equal(moved.items[0].x, 4);
  assert.match(nudge(moved.items, items[0].id, [1, 0], van).reason, /already there/);
  assert.match(nudge(items, items[0].id, [-1, 0], van).reason, /wall/);
});

test("a stand carries what sits on it", () => {
  const items = [piece("stand_36", 0, 0), piece("griddle_36", 0, 0)];
  const { items: next } = moveTo(items, items[0].id, 40, 0, van);
  assert.deepEqual(next.map((item) => item.x), [40, 40]);
});

test("turning a piece longer than the truck is deep says why", () => {
  const items = [piece("table_72")];
  assert.match(turn(items, items[0].id, { width: 120, depth: 66 }).reason, /Too long to turn: 72 in/);
  assert.equal(turn(items, items[0].id, van).items[0].rotation, 90);
});

test("new pieces stay off the door, sit on stands, slide under sinks and hoods go over heat", () => {
  const items = build(["sink_3comp", "stand_36", "griddle_36", "hood_4ft_deep", "water_tank_fresh", "fire_ext", "sink_hand"]);
  assert.deepEqual(ids(checkKitchen(items, van).filter((check) => check.level === "fix")), []);
  assert.equal(findUncoveredHeat(items).length, 0);
  const [stand, griddle] = [items[1], items[2]];
  assert.ok(rectanglesOverlap(rectFor(stand), rectFor(griddle)));
});

test("low pieces with no room inside are hung under the truck; off pieces take no floor", () => {
  const tiny = { width: 30, depth: 30 };
  const added = addPiece([], "water_tank_fresh", tiny);
  assert.equal(added.item.place, "outside");
  const pump = addPiece(added.items, "pl-8", tiny);
  const listed = listPieces(pump.items);
  assert.deepEqual([listed.under.length, listed.noSpace.length, listed.inside.length], [1, 1, 0]);
  assert.equal(totalPrice(pump.items), 410 + 160);
  assert.equal(floorUse(pump.items, tiny), 0);
  assert.match(addPiece([], "table_72", tiny).reason, /bigger than this truck/);
});

test("a smaller truck sets pieces aside without losing them, and a bigger one brings them back", () => {
  const items = [piece("table_72", 90, 0), piece("fire_ext", 100, 70)];
  const small = fitToSize(items, { width: 60, depth: 40 });
  assert.equal(small.length, 2);
  assert.equal(small[0].place, "aside");
  assert.deepEqual([small[1].place, small[1].x, small[1].y], [null, 51, 32]);
  assert.equal(totalPrice(small), 245);
  assert.equal(fitToSize(small, van)[0].place, null);
  assert.equal(fitToSize(small, van)[0].x, 90);
});

test("saved kitchens keep their old size, old ids still open, and nothing pokes through a wall", () => {
  const kitchen = fromLayout({ truck_model: "cargo_van", equipment: [{ id: "a", equipmentId: "pl-2", x: 0, y: 0, rotation: 0 }, { id: "b", equipmentId: "griddle_36", x: 84, y: 42, rotation: 0 }] });
  assert.deepEqual([kitchen.vehicle, kitchen.width, kitchen.depth], ["truck_04", 120, 66]);
  assert.equal(kitchen.equipment[0].equipmentId, "pl-2");
  assert.equal(kitchen.equipment[1].y, 34, "the griddle is now deeper, so it is slid in");
  assert.equal(fromLayout({ truck_model: "food_cart", interior: { width: 90, depth: 36 }, equipment: [] }).width, 90);
});

test("what inspectors ask for and what is worth a thought are listed, apart from mistakes", () => {
  const checks = checkKitchen([], van);
  assert.deepEqual(ids(checks), [
    "must-sink_hand", "must-sink_3comp", "must-water_tank_30", "must-waste_tank_42", "must-water_heater", "must-pl-8", "must-fire_ext", "must-fire_ext_abc", "must-gas_alarm",
    "cold", "power",
  ]);
  assert.equal(checks.filter((check) => check.level === "fix").length, 0, "An empty plan has nothing to fix.");
  assert.equal(checks[2].text, "A fresh water tank, the size you need");
  for (const { find } of checks) assert.ok(searchEquipment(find, PLACEABLE).length, `"${find}" must find something to add.`);
  assert.ok(!ids(checkKitchen([piece("pl-5", 0, 0, { place: "outside" })], van)).includes("must-water_tank_30"), "any size will do");
});

test("blocked door, tall piece at the window and no walkway are found", () => {
  assert.ok(ids(checkKitchen([piece("table_36", 132, 60)], van)).includes("door"));
  assert.ok(ids(checkKitchen([piece("wire_shelf", 66, 0)], van)).includes("window-wire_shelf@66,0"));
  // A wall of tables across the truck between the door and the sink.
  const wall = [piece("sink_hand", 0, 0), piece("table_72", 60, 0, { rotation: 90 }), piece("table_24", 60, 60)];
  assert.equal(unreachable(wall, van).length, 1);
  assert.equal(unreachable([piece("sink_hand", 0, 0)], van).length, 0);
  assert.ok(ids(checkKitchen(wall, van)).includes("walkway"));
  assert.ok(!ids(checkKitchen(wall, van, false)).includes("walkway"), "carts have no walkway");
});

test("a piece sticking out of a hood says by how much and which hood would cover it", () => {
  const checks = checkKitchen([piece("griddle_36"), piece("hood_4ft")], van);
  const hood = checks.find((check) => check.id.startsWith("hood-"));
  assert.match(hood.text, /sticks out 2 in past the hood\. The Hood, 4 ft × 40 in, with fan would cover it/);
});

test("a suggested hood comes with the warning that it may need to be bigger", () => {
  const hood = checkKitchen([piece("griddle_48")], van).find((check) => check.id.startsWith("hood-"));
  assert.equal(hood.text, 'The 48" Flat-Top Griddle has no hood over it. The Hood, 4 ft × 30 in, with fan would cover it. Many rules want a hood to reach 6 in past the gear on each open side, so you may need a bigger one. Ask your hood installer.');
});

test("hot cooking gear without a hood fire system is listed with what inspectors ask for", () => {
  const fire = (...equipment) => checkKitchen(equipment, van).find((check) => check.id === "fire");
  assert.equal(fire(piece("fryer_single"), piece("hood_4ft", 0, 0, { id: "hood" })).level, "need");
  assert.equal(fire(piece("convection_half")).level, "think");
  assert.equal(fire(piece("fryer_single"), piece("hv-3", 0, 0, { place: "outside" })), undefined);
  assert.equal(fire(piece("table_36")), undefined);
});

test("a freezer alone does not count as a fridge", () => {
  const cold = (id) => ids(checkKitchen([piece(id)], van)).includes("cold");
  assert.deepEqual(["reach_in_freezer", "undercounter_freezer", "undercounter_fridge_1"].map(cold), [true, true, false]);
});

test("waste tanks are compared with fresh tanks", () => {
  const waste = (...tanks) => checkKitchen(tanks.map((id, i) => piece(id, 0, 0, { id: `${i}`, place: "outside" })), van).find((check) => check.id === "waste")?.text || "";
  assert.match(waste("water_tank_fresh", "waste_tank_42"), /too small/);
  assert.match(waste("water_tank_fresh", "waste_tank_65"), /California/);
  assert.equal(waste("water_tank_fresh", "waste_tank_75"), "");
});

test("sizes read in feet and inches", () => {
  assert.equal(feetText(168), "14 ft");
  assert.equal(feetText(70), "5 ft 10 in");
});

test("two pieces nobody can stand between are one thing to fix", () => {
  const range = piece("range_4burner", 0, 0); // 24 x 34
  const prep = piece("pizza_prep", 0, 47); // 68 x 37, against the other wall
  assert.deepEqual(crowded([range, prep], van).map(({ item, other, gap }) => [item.id, other.id, gap]), [[range.id, prep.id, 13], [prep.id, range.id, 13]]);
  const told = checkKitchen([range, prep], van).filter((check) => check.id.startsWith("room-"));
  assert.equal(told.length, 1);
  assert.match(told[0].text, /^Only 13 in between the 4-Burner Range with Oven and the Pizza Prep Table/);
  assert.equal(told[0].pieceId, range.id);
  // A square piece can be used from any side, and with room in front of both there is nothing to say.
  assert.deepEqual(crowded([piece("convection_full", 0, 0), prep], van).map(({ item }) => item.id), [prep.id]);
  assert.deepEqual(crowded([range, { ...prep, x: 60 }], van), []);
  // Shelves and bins need no standing room.
  assert.deepEqual(crowded([piece("trash_can", 0, 0), piece("wire_shelf", 0, 15)], van), []);
});

test("a new piece finds a spot with room to stand, on a wall that has one", () => {
  for (const names of [["convection_full", "pizza_prep"], ["range_6burner", "undercounter_fridge_2"], ["fryer_double", "sandwich_prep_60", "sink_3comp"]]) {
    assert.deepEqual(crowded(build(names), van, 30), [], names.join(", "));
  }
});

test("a piece with no good spot says what is wrong", () => {
  assert.equal(addPiece([], "range_6burner", { width: 60, depth: 60 }).note, "The 6-Burner Range with Oven leaves only 26 in to walk past in a truck this narrow.");
  const small = { width: 120, depth: 70 };
  let items = [];
  const notes = [];
  for (const id of ["range_4burner", "sink_3comp", "table_48", "table_36", "reach_in_fridge"]) {
    const result = addPiece(items, id, small);
    if (result.items) items = result.items;
    notes.push(result.note ?? result.reason);
    if (result.reason) assert.equal(result.item.place, "aside"); // ready to be fitted in by a new arrangement
  }
  assert.equal(notes[0], "");
  assert.ok(notes.slice(1).some((note) => /^There is no good spot left for the .*: it stands in the way here\.$/.test(note)), notes.join(" | "));
});

test("a tank on the open floor takes floor and is in the way; under a sink it is not", () => {
  const tank = equipmentById("fresh_tank_40") || PLACEABLE.find((item) => item.tank === "fresh");
  const alone = [piece(tank.id, 0, 0)];
  assert.ok(floorUse(alone, van) > 0);
  const sink = piece("sink_3comp", 0, 0);
  const under = { ...piece(tank.id, 0, 0), id: "tank" };
  const share = floorUse([sink], van);
  if (tank.w <= 60 && tank.d <= 20) assert.equal(floorUse([sink, under], van), share);
});
