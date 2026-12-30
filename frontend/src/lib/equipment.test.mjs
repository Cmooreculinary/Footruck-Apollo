import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { EQUIPMENT, EQUIPMENT_CATEGORIES, PLACEABLE, equipmentById, missingMusts, searchEquipment, sizeText } from "../config/equipment.js";

const names = (items) => items.map((item) => item.name);

// Ids people already have in saved kitchens and saved lists, from before the two lists became one.
const SAVED_BEFORE = `griddle_24 griddle_36 griddle_48 fryer_single fryer_double charbroiler_24 charbroiler_36 range_2burner
  range_4burner range_6burner convection_half convection_full pizza_deck microwave undercounter_fridge_1 undercounter_fridge_2
  undercounter_freezer sandwich_prep_48 sandwich_prep_60 pizza_prep display_case ice_bin ice_machine table_24 table_36 table_48
  table_72 shelf_wall sheet_rack wire_shelf sink_3comp sink_hand water_heater water_tank_fresh water_tank_gray hood_4ft hood_6ft
  hood_8ft fire_ext espresso coffee_brewer tea_dispenser fountain smoothie soft_serve heat_lamp warming_drawer hot_cabinet
  steam_table pos_terminal ticket_rail`.split(/\s+/).concat(
  [["ch", 6], ["ck", 12], ["rf", 10], ["sw", 10], ["hv", 8], ["pl", 10], ["el", 10], ["sv", 10]]
    .flatMap(([kind, count]) => Array.from({ length: count }, (_, i) => `${kind}-${i + 1}`)),
);

test("every piece saved before the lists were joined still opens", () => {
  assert.equal(SAVED_BEFORE.length, 51 + 76);
  assert.deepEqual(SAVED_BEFORE.filter((id) => !equipmentById(id)), []);
});

test("each id means one thing", () => {
  const ids = EQUIPMENT.flatMap((item) => [item.id, ...(item.was || [])]);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(new Set(names(EQUIPMENT)).size, EQUIPMENT.length, "Two pieces share a name.");
});

test("every piece says what it is for, and its price sits inside the listings it came from", () => {
  const categories = new Set(EQUIPMENT_CATEGORIES.map((category) => category.id));
  const sources = readFileSync(fileURLToPath(new URL("../../../docs/equipment-sources.md", import.meta.url)), "utf8");
  for (const item of EQUIPMENT) {
    assert.ok(item.what?.length > 10, `${item.id} needs a line on what it is for.`);
    assert.ok(categories.has(item.cat), `${item.id} has no category.`);
    assert.ok(["low", "mid", "top"].includes(item.tier), `${item.id} has no price level.`);
    assert.ok(item.low <= item.price && item.price <= item.high, `${item.id} costs ${item.price}, outside ${item.low} to ${item.high}.`);
    assert.ok(sources.includes(`| ${item.id} |`), `${item.id} is missing from docs/equipment-sources.md.`);
    if (item.photo) assert.ok(existsSync(fileURLToPath(new URL(`../../public${item.photo}`, import.meta.url))), `${item.photo} must exist.`);
  }
});

test("pieces drawn on the floor plan have a real size", () => {
  const levels = new Set(["floor", "counter", "overhead", "low", "off"]);
  for (const item of PLACEABLE) {
    assert.ok(levels.has(item.level), `${item.id} has an unknown level.`);
    if (item.level !== "off") assert.ok(item.w >= 4 && item.d >= 4 && item.w <= 100 && item.d <= 60, `${item.id} needs a size.`);
    if (item.level === "low") assert.ok(item.h <= 20, `${item.id} is too high to go under a sink.`);
    if (item.level === "floor" && item.h > 45) assert.equal(item.tall, true, `${item.id} would block the window.`);
  }
  assert.equal(sizeText(equipmentById("griddle_24")), "24 × 30 × 17 in");
});

test("the things needed almost everywhere are asked for once, whatever size you pick", () => {
  assert.deepEqual(names(missingMusts([])), [
    "Hand Sink", "3-Compartment Sink", "Fresh Water Tank, 30 gal", "Waste Water Tank, 42 gal", "Water Heater, 6 gal", "Water Pump, 12 volt",
    "Class K Fire Extinguisher", "ABC Fire Extinguisher, 5 lb", "Propane and Carbon Monoxide Alarm", "Thermometers: 2 probes, 2 for fridges",
  ]);
  const left = names(missingMusts(["pl-5", "waste_tank_75", "pl-1", "gone"]));
  assert.equal(left.some((name) => /Tank|3-Compartment/.test(name)), false);
  assert.equal(left.length, 7);
});

test("there is a big enough waste tank for the usual fresh tank", () => {
  const waste = EQUIPMENT.filter((item) => item.tank === "waste").map((item) => item.gallons);
  assert.ok(waste.some((gallons) => gallons >= 50 * 1.15), "FDA Food Code 5-401.11 asks for 15% more.");
  assert.ok(waste.some((gallons) => gallons >= 50 * 1.5), "California asks for 50% more.");
});

test("everyday words find equipment", () => {
  const first = (text) => names(searchEquipment(text));
  assert.ok(first("grill").includes('24" Charbroiler'));
  assert.ok(first("refrigerator").includes("Under-Counter Fridge, 1 door"));
  assert.ok(first("fridges").includes("Under-Counter Fridge, 2 doors"));
  assert.ok(first("stove").includes("4-Burner Range with Oven"));
  assert.ok(first("sink").includes("3-Compartment Sink"));
  assert.ok(first('36" griddle').includes('36" Flat-Top Griddle'));
  assert.ok(first("credit card").includes("Card Reader and Register"));
  assert.equal(first("light")[0], "LED Ceiling Light, 2 × 4 ft", "The name counts more than the category.");
  assert.equal(first("gas")[0], "Gas Generator, 7,500 watts");
  assert.ok(first("gas").every((name) => !/Water Tank/.test(name)), "gas is not the plural of ga(l).");
  assert.ok(first("ac").includes("Mini-Split A/C") && !first("ac").includes('Wire Shelving, 36"'), "ac is not the middle of rack.");
  for (const word of ["handwash", "hot box", "menu board", "flattop", "knives", "bread truck", "genny", "propane", "rice cooker", "reach in", "smoker", "trompo", "slushie", "garbage", "tent", "extension cord", "first aid", "shelves", "dishwasher"]) assert.ok(first(word).length, word);
  assert.ok(first("refridgerator").includes("Under-Counter Fridge, 1 door"));
  assert.ok(first("griddel").includes('36" Flat-Top Griddle'));
  assert.deepEqual(first("spaceship"), []);
  assert.equal(searchEquipment("  ").length, EQUIPMENT.length);
});

test("the thermometer line is about holding food, not cooking it", () => {
  const unsafe = EQUIPMENT.filter((item) => [item.what, item.tip].some((text) => /is safe\b.*135°F/.test(text || "")));
  assert.deepEqual(names(unsafe), []);
  const { what } = equipmentById("sw-8");
  assert.equal(what, "For holding food: cold at 41°F or less, hot at 135°F or more. Cooking needs more heat.");
  assert.doesNotMatch(what, /Tells you food is safe/);
  const longestOther = Math.max(...EQUIPMENT.filter((item) => item.id !== "sw-8").map((item) => item.what.length));
  assert.ok(what.length <= longestOther, `${what.length} characters; the longest other card has ${longestOther}.`);
});
