import test from "node:test";
import assert from "node:assert/strict";
import { analyzeBreakEven } from "./breakEven.mjs";
import { analyzeBudget, monthlyLoanPayment, platesToCoverMonth } from "./startupBudget.mjs";
import { weekPay, monthlyPay } from "./payrollPlan.mjs";
import { costRecipe, scaleRecipe } from "./recipeMath.mjs";

test("a plate less than break-even loses money and the target covers the bills", () => {
  for (const fixed of [1, 205, 456789]) for (const margin of [-1, 0, 1, 3, 55, 249, 1299]) {
    const price = (500 + margin) / 100;
    const result = analyzeBreakEven({ fixedExpenses: fixed / 100, avgMenuPrice: price, avgCostPerPlate: 5, operatingDays: 23, avgCustomersPerDay: 37 });
    const plan = platesToCoverMonth(fixed / 100, { avg_menu_price: price, avg_cost_per_plate: 5, operating_days: 23 });
    assert.equal(result.netProfit, (23 * 37 * margin - fixed) / 100);
    assert.equal(result.totalRevenue, 23 * 37 * (500 + margin) / 100);
    assert.equal(result.foodCost, 23 * 37 * 5);
    if (margin <= 0) {
      assert.equal(result.breakEvenUnits, null);
      assert.equal(plan, null);
    } else {
      const count = result.breakEvenUnits;
      assert.ok(count * margin >= fixed && (count - 1) * margin < fixed);
      assert.deepEqual(plan, { plates: count, perDay: result.platesPerDay });
    }
  }
});

test("rounding a loan payment leaves at most half a cent per installment plus interest", () => {
  for (const apr of [0, 0.1, 5.25, 12, 29.99]) for (const months of [1, 12, 60, 120]) {
    const payment = monthlyLoanPayment(3999999, apr, months);
    let balance = 3999999, tolerance = 0;
    for (let i = 0; i < months; i++) {
      balance += balance * apr / 1200 - payment;
      tolerance += tolerance * apr / 1200 + 0.5;
    }
    assert.ok(Math.abs(balance) <= tolerance + 1e-6);
  }
  for (let pct = 0; pct <= 100; pct++) {
    const budget = analyzeBudget({ oneTime: [{ amount: 14.50 }], monthly: [], contingencyPercent: pct });
    assert.equal(budget.contingency, Math.floor((1450 * pct + 50) / 100) / 100);
  }
});

test("minutes, overtime premium and annualized pay reconcile", () => {
  for (const minutes of [0, 1, 2399, 2400, 2401, 2880]) for (const rate of [725, 1537, 2500]) {
    const wages = weekPay(minutes, rate).wages;
    const due = (minutes * rate + Math.max(0, minutes - 2400) * rate / 2) / 60;
    assert.equal(wages, Math.round(due));
    assert.ok(Math.abs(monthlyPay(wages) * 1200 - wages * 52) <= 6.000001);
  }
});

test("scaling preserves per-serving cost across the allowed waste range", () => {
  const ingredients = [{ qty: 2.5, unitCost: 4.59 }, { qty: 3, unitCost: 0.83 }];
  for (let waste = 0; waste <= 90; waste++) {
    const recipe = costRecipe({ ingredients, batchYield: 7, wastePercent: waste });
    const scaled = scaleRecipe({ ingredients, batch_yield: 7, waste_percent: waste }, 97);
    assert.ok(Math.abs(scaled.costPerServing - recipe.costPerServing) < 1e-10);
    assert.ok(Math.abs(scaled.totalCost * (100 - waste) / 100 - recipe.subtotal * 97 / 7) < 1e-9);
  }
});
