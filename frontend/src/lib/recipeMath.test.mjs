import test from "node:test";
import assert from "node:assert/strict";
import { convertAmount, costRecipe, formatBuy, formatMinutes, formatPrice, formatQty, freeName, newestRecipes, nextId, pricePerUnit, scaleRecipe } from "./recipeMath.mjs";

const chili = {
  name: "Chili",
  batch_yield: 20,
  waste_percent: 10,
  ingredients: [
    { name: "Beef", qty: "4", unit: "kg", unitCost: 10 },
    { name: "Beans", qty: 5, unit: "kg", unitCost: 2 },
  ],
};

test("cost per serving uses the recipe's own yield and waste", () => {
  const cost = costRecipe({ ingredients: chili.ingredients, batchYield: 20, wastePercent: 10 });
  assert.equal(cost.subtotal, 50);
  assert.equal(cost.total.toFixed(4), "55.5556"); // 50 / 0.90
  assert.equal(cost.waste.toFixed(4), "5.5556");
  assert.equal(cost.costPerServing.toFixed(4), "2.7778");
  assert.equal(costRecipe({ ingredients: chili.ingredients, batchYield: 10, wastePercent: 10 }).costPerServing.toFixed(4), "5.5556");
});

test("a missing yield has no cost per serving instead of a wrong one", () => {
  assert.equal(costRecipe({ ingredients: chili.ingredients, batchYield: "" }).costPerServing, null);
});

test("changing the servings changes quantities and total, not cost per serving", () => {
  const scaled = scaleRecipe(chili, 50);
  assert.equal(scaled.factor, 2.5);
  assert.equal(scaled.ingredients[0].target, 10);
  assert.equal(scaled.ingredients[0].buy.toFixed(2), "11.11"); // 10 / 0.90
  assert.equal(scaled.totalCost.toFixed(2), "138.89");
  assert.equal(scaled.costPerServing.toFixed(2), "2.78");
  assert.equal(scaleRecipe(chili, 100).totalCost.toFixed(2), "277.78");
});

test("scaling refuses blank or zero servings", () => {
  for (const target of [0, NaN, "", -5, 30.7, null]) assert.equal(scaleRecipe(chili, target), null);
  assert.equal(scaleRecipe({ ...chili, batch_yield: 0 }, 50), null);
});

test("the library shows only the newest version of each recipe", () => {
  const list = newestRecipes([
    { name: "Chili", created_at: "2026-01-01", batch_yield: 1 },
    { name: "chili ", created_at: "2026-02-01", batch_yield: 2 },
    { name: "Tacos", created_at: "2026-01-15", batch_yield: 3 },
  ]);
  assert.deepEqual(list.map((recipe) => recipe.batch_yield), [2, 3]);
});

test("the first row added to an empty list gets a usable id", () => {
  assert.equal(nextId([]), 1);
  assert.equal(nextId([{ id: 4 }]), 5);
});

test("times read naturally", () => {
  assert.deepEqual([45, 720, 90].map(formatMinutes), ["45 min", "12 h", "1 h 30 min"]);
});

test("waste is the share lost, so what you buy is the need divided by what is left", () => {
  const scaled = scaleRecipe({ batch_yield: 1, waste_percent: 30, ingredients: [{ name: "Pork", qty: 4.5, unit: "lb", unitCost: 2 }] }, 1);
  assert.equal(scaled.ingredients[0].buy.toFixed(2), "6.43");
  assert.equal(scaled.totalCost.toFixed(2), "12.86");
  for (const waste of [91, 100, -1, "?"]) {
    assert.equal(costRecipe({ ingredients: chili.ingredients, batchYield: 2, wastePercent: waste }).total, null);
    assert.equal(scaleRecipe({ ...chili, waste_percent: waste }, 5), null);
  }
});

test("a case price becomes a price per unit, between weights or between volumes only", () => {
  assert.equal(pricePerUnit({ paid: 45, size: 40, packUnit: "lb", unit: "lb" }), 1.125);
  assert.equal(pricePerUnit({ paid: 32, size: 2, packUnit: "lb", unit: "oz" }), 1);
  assert.equal(pricePerUnit({ paid: 12.8, size: 1, packUnit: "gal", unit: "fl oz" }), 0.1);
  assert.equal(pricePerUnit({ paid: 30, size: 48, packUnit: "each", unit: "each" }), 0.625);
  assert.equal(pricePerUnit({ paid: 10, size: 1, packUnit: "lb", unit: "cup" }), null);
  assert.equal(pricePerUnit({ paid: 10, size: 1, packUnit: "case", unit: "each" }), null);
  assert.equal(pricePerUnit({ paid: 10, size: 0, packUnit: "lb", unit: "lb" }), null);
  assert.equal(convertAmount(1, "kg", "g"), 1000);
});

test("small amounts never read as nothing", () => {
  assert.equal(formatQty(0.004, "kg"), "4 g");
  assert.equal(formatQty(0.05, "lb"), "0.8 oz");
  assert.equal(formatQty(0.001, "bag"), "0.001 bag");
  assert.equal(formatQty(6.428571, "lb"), "6.43 lb");
  assert.equal(formatPrice(0.0023148), "$0.00231");
});

test("keeping both gets a name nobody has", () => {
  assert.equal(freeName("Chili ", [{ name: "chili" }, { name: "CHILI (2)" }]), "Chili (3)");
});

test("a shopping list uses the unit people buy in", () => {
  const shop = { shopping: true };
  assert.equal(formatBuy(365.85, "oz", shop), "22.87 lb");
  assert.equal(formatBuy(91.46, "cup", shop), "5.72 gal");
  assert.equal(formatBuy(10, "cup", shop), "2.5 qt");
  assert.equal(formatBuy(2500, "g", shop), "2.5 kg");
  assert.equal(formatBuy(40, "oz", shop), "40 oz");
  assert.equal(formatBuy(365.85, "oz"), "365.85 oz"); // beside a box that says oz, it stays oz
});

test("more than one is said as more than one", () => {
  assert.equal(formatBuy(2.1, "bag"), "3 bags");
  assert.equal(formatBuy(6.5, "bunch"), "7 bunches");
  assert.equal(formatBuy(0.4, "case"), "1 case");
  assert.equal(formatQty(0.5, "cup"), "0.5 cup");
  assert.equal(formatBuy(11.4, "each"), "12");
});

test("the price from a case is short enough to read", () => {
  assert.equal(pricePerUnit({ paid: 45.83, size: 1000, packUnit: "each", unit: "each" }), 0.04583);
  assert.equal(pricePerUnit({ paid: 32, size: 16, packUnit: "lb", unit: "oz" }), 0.125);
  assert.equal(pricePerUnit({ paid: 45, size: 40, packUnit: "lb", unit: "lb" }), 1.125);
  assert.equal(pricePerUnit({ paid: 100, size: 3, packUnit: "lb", unit: "lb" }), 33.3333);
});
