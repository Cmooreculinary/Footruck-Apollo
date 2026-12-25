import test from "node:test";
import assert from "node:assert/strict";
import { analyzeBudget, monthlyLoanPayment, platesToCoverMonth } from "./startupBudget.mjs";

const budget = {
  oneTime: [{ label: "Truck", amount: "45000" }, { label: "Equipment", amount: 15000 }, { label: "Permits", amount: "" }],
  monthly: [{ label: "Commissary", amount: 700 }, { label: "Insurance", amount: 300 }],
  contingencyPercent: 10, reserveMonths: 3, ownCash: 30000, loanAmount: 40000, loanRatePercent: 9, loanMonths: 60,
};

test("loan payment matches the standard amortization formula", () => {
  assert.equal(monthlyLoanPayment(4000000, 9, 60), 83033);
  assert.equal(monthlyLoanPayment(1200000, 0, 12), 100000);
  assert.equal(monthlyLoanPayment(0, 9, 0), 0);
  assert.equal(monthlyLoanPayment(4000000, 9, 0), null);
});

test("the budget covers the build, surprises and a cash reserve", () => {
  const result = analyzeBudget(budget);
  assert.equal(result.oneTimeTotal, 60000);
  assert.equal(result.contingency, 6000);
  assert.equal(result.monthlyTotal, 1830.33);
  assert.equal(result.reserve, 5490.99);
  assert.equal(result.needed, 71490.99);
  assert.equal(result.gap, 1490.99);
  assert.equal(result.openingCash, 4000);
  assert.ok(Math.abs(result.monthsCovered - 2.185) < 0.001);
});

test("empty budgets and overspending stay readable", () => {
  const empty = analyzeBudget({ oneTime: [], monthly: [] });
  assert.equal(empty.needed, 0);
  assert.equal(empty.monthsCovered, null);
  assert.equal(analyzeBudget({ ...budget, ownCash: 0 }).monthsCovered, 0);
});

test("plates needed come from the owner's own price and plate cost", () => {
  const breakEven = { avg_menu_price: 12, avg_cost_per_plate: 4, operating_days: 20 };
  assert.deepEqual(platesToCoverMonth(1830.33, breakEven), { plates: 229, perDay: 12 });
  assert.equal(platesToCoverMonth(1830.33, { ...breakEven, avg_cost_per_plate: 12 }), null);
  assert.equal(platesToCoverMonth(1830.33, null), null);
});
