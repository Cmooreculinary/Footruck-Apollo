import test from "node:test";
import assert from "node:assert/strict";
import { buildBusinessPlan } from "./businessPlan.mjs";

const empty = {
  design: null, kitchen: null, budget: null, break_even: null, customers: null, dish: null, payroll: null, recipes: [], permits: [],
};
const budget = {
  notes: { business_name: "Smoke & Salt", concept: "Barbecue from a trailer." },
  one_time: [{ label: "Truck or trailer", amount: 40000 }, { label: "Permits and licenses", amount: 0 }],
  monthly: [{ label: "Insurance", amount: 500 }],
  contingency_percent: 10, reserve_months: 3, own_cash: 20000, loan_amount: 24000, loan_rate_percent: 0, loan_months: 48,
};
const rowsOf = (plan, title) => Object.fromEntries(plan.sections.find((section) => section.title === title).rows);

test("an empty account gets a list of what to add, and no invented sections", () => {
  const plan = buildBusinessPlan(empty);
  assert.deepEqual(plan.sections, []);
  assert.equal(plan.missing.length, 13);
});

test("money sections add up", () => {
  const plan = buildBusinessPlan({
    ...empty, budget,
    break_even: { fixed_expenses: 0, avg_menu_price: 14, avg_cost_per_plate: 4, operating_days: 20, avg_customers_per_day: 30 },
  });
  assert.equal(plan.name, "Smoke & Salt");
  const needed = rowsOf(plan, "Money needed to open");
  assert.equal(needed["Total needed"], "$47,000.00"); // 40,000 + 4,000 + 3 x (500 + 500 loan)
  assert.equal("Permits and licenses" in needed, false);
  assert.equal(rowsOf(plan, "Where the money comes from")["Still to find"], "$3,000.00");
  const sales = rowsOf(plan, "Sales needed");
  assert.equal(sales["Plates a month to cover the bills above"], "100");
  assert.equal(sales["Plates a day, open 20 days a month"], "5");
});

test("only the newest save of each recipe is listed", () => {
  const plan = buildBusinessPlan({
    ...empty, recipes: [{ name: "Brisket", cost_per_serving: 4 }, { name: "brisket ", cost_per_serving: 9 }],
  });
  assert.deepEqual(plan.sections.find((section) => section.title === "Menu").rows, [["Brisket", "$4.00 ingredient cost a serving"]]);
});

test("a loan without a length and plates sold at a loss are both called out", () => {
  const plan = buildBusinessPlan({
    ...empty, budget: { ...budget, loan_months: 0 },
    break_even: { fixed_expenses: 0, avg_menu_price: 4, avg_cost_per_plate: 5, operating_days: 20, avg_customers_per_day: 30 },
  });
  assert.ok(plan.missing.some((item) => item.includes("loan runs")));
  assert.ok(plan.missing.some((item) => item.includes("cost more than their price")));
});
