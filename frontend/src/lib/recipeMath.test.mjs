import test from "node:test";
import assert from "node:assert/strict";
import { costRecipe, formatMinutes, newestRecipes, nextId, scaleRecipe } from "./recipeMath.mjs";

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
  assert.equal(cost.waste, 5);
  assert.equal(cost.costPerServing, 2.75);
  assert.equal(costRecipe({ ingredients: chili.ingredients, batchYield: 10, wastePercent: 10 }).costPerServing, 5.5);
});

test("a missing yield has no cost per serving instead of a wrong one", () => {
  assert.equal(costRecipe({ ingredients: chili.ingredients, batchYield: "" }).costPerServing, null);
});

test("changing the servings changes quantities and total, not cost per serving", () => {
  const scaled = scaleRecipe(chili, 50);
  assert.equal(scaled.factor, 2.5);
  assert.equal(scaled.ingredients[0].target, 10);
  assert.equal(scaled.ingredients[0].buy.toFixed(2), "11.00");
  assert.equal(scaled.totalCost.toFixed(2), "137.50");
  assert.equal(scaled.costPerServing.toFixed(2), "2.75");
  assert.equal(scaleRecipe(chili, 100).totalCost.toFixed(2), "275.00");
});

test("scaling refuses blank or zero servings", () => {
  for (const target of [0, NaN, "", -5]) assert.equal(scaleRecipe(chili, target), null);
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
