import test from "node:test";
import assert from "node:assert/strict";
import { equipmentById } from "../config/equipment.js";
import {
  MONTHLY_LINES, alreadyInKitchen, analyzeBudget, breakEvenWithBills, countsTruckTwice, linesFromBreakEven, monthlyLoanPayment, platesToCoverMonth,
} from "./startupBudget.mjs";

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

const scenario = {
  name: "Weekday", avg_menu_price: 13.5, avg_cost_per_plate: 4.35, operating_days: 22, avg_customers_per_day: 80, fixed_expenses: 6200,
  fixed_costs: [{ label: "Insurance", amount: 5200 }, { label: "Permits and licenses", amount: 1000 }],
  plate_costs: { food: 4.35, packaging: null, card_fee_percent: null },
};

test("bills copy both ways so Break-Even and the budget agree", () => {
  const lines = linesFromBreakEven({ ...scenario, fixed_costs: [{ label: "Permits and licenses", amount: 1000 / 12 }] });
  assert.deepEqual(lines, [{ label: "Permits and licenses", amount: 83.33 }]);
  assert.deepEqual(linesFromBreakEven({ fixed_expenses: 6200 }), [{ label: "All monthly bills", amount: 6200 }]);

  const sent = breakEvenWithBills(scenario, [{ label: "Insurance", amount: 700 }, { label: "Crew pay", amount: 2000 }], 1037.92);
  assert.equal(sent.total, 3737.92);
  assert.equal(sent.scenario.fixed_expenses, 3737.92);
  assert.equal(sent.scenario.break_even_units, 409); // 3737.92 / 9.15 = 408.5
  assert.equal(sent.scenario.name, "Weekday");
  // Copying back with the loan still in the budget does not count it twice.
  const back = linesFromBreakEven(sent.scenario, { hasLoan: true });
  assert.equal(analyzeBudget({ oneTime: [], monthly: back }).monthlyTotal, 2700);
});

test("a yearly permit survives the round trip, and a likely double is pointed out", () => {
  const saved = { ...scenario, fixed_costs: [{ label: "Permits and licenses", amount: 1000 / 12 }] };
  const sent = breakEvenWithBills(saved, linesFromBreakEven(saved), 0);
  assert.equal(sent.scenario.fixed_costs[0].amount, 1000 / 12);
  assert.equal(countsTruckTwice([{ label: "Truck payment", amount: 900 }], 1037.92), true);
  assert.equal(countsTruckTwice([{ label: "Truck payment", amount: 900 }], 0), false);
  assert.ok(MONTHLY_LINES.includes("Crew pay"));
});

test("a hood and a generator inside the kitchen estimate are not counted twice", () => {
  const kitchen = { estimated_cost: 16340, equipment: [{ equipmentId: "el-1" }, { equipmentId: "hood_48" }, { equipmentId: "sink_hand" }] };
  const hood = kitchen.equipment.map(({ equipmentId }) => equipmentById(equipmentId)).some((piece) => piece?.level === "overhead");
  const lines = (equipment, hoodCost, power) => [
    { label: "Kitchen equipment", amount: equipment }, { label: "Hood and fire suppression", amount: hoodCost }, { label: "Generator and propane", amount: power },
  ];
  assert.deepEqual(alreadyInKitchen(lines(16340, 0, 1200), kitchen), ["Generator and propane"]);
  if (hood) assert.deepEqual(alreadyInKitchen(lines(16340, 900, 1200), kitchen), ["Hood and fire suppression", "Generator and propane"]);
  assert.deepEqual(alreadyInKitchen(lines(16340, null, 0), kitchen), []);
  assert.deepEqual(alreadyInKitchen(lines(9000, 900, 1200), kitchen), []); // their own number, not ours
  assert.deepEqual(alreadyInKitchen(lines(16340, 900, 1200), null), []);
});

test("startup cost and required plates use the same half-up rounding as displayed money", () => {
  const result = analyzeBudget({ oneTime: [{ label: "Supplies", amount: 1.005 }], monthly: [], contingencyPercent: 0, reserveMonths: 0 });
  assert.equal(result.oneTimeTotal, 1.01);
  assert.deepEqual(platesToCoverMonth(1.005, { avg_menu_price: 1, avg_cost_per_plate: 0, operating_days: 1 }), { plates: 2, perDay: 2 });
});
