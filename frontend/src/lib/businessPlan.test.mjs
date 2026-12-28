import test from "node:test";
import assert from "node:assert/strict";
import { buildBusinessPlan } from "./businessPlan.mjs";

const empty = {
  design: null, kitchen: null, budget: null, break_even: null, customers: null, dish: null, payroll: null, recipes: [], permits: [],
};
const budget = {
  notes: { business_name: "Smoke & Salt", concept: "Barbecue from a trailer." },
  one_time: [{ label: "Truck or trailer", amount: 40000 }, { label: "Permits and licenses", amount: null }],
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
  assert.equal(needed["Total so far, not the full cost"], "$47,000.00"); // 40,000 + 4,000 + 3 x (500 + 500 loan)
  assert.equal(needed["Permits and licenses"], "Not priced yet");
  assert.equal(rowsOf(plan, "Where the money comes from")["Still to find, before the missing costs"], "$3,000.00");
  const sales = rowsOf(plan, "Sales needed");
  assert.equal(sales["Plates a month to cover the bills above"], "100");
  assert.equal(sales["Plates a day, open 20 days a month"], "5");
});

test("a blank cost is called out, and a typed zero is a real price", () => {
  const costs = {
    ...budget,
    one_time: [{ label: "Truck", amount: 20000 }, { label: "Permits", amount: null }, { label: "Hood", amount: null }],
    monthly: [{ label: "Parking", amount: 500 }, { label: "Insurance", amount: null }, { label: "Wages", amount: null }],
    loan_amount: null, loan_rate_percent: null, loan_months: null,
  };
  const plan = buildBusinessPlan({ ...empty, budget: costs });
  assert.ok(plan.missing.some((item) => item.startsWith("One-time costs with no price: Permits, Hood.")));
  assert.ok(plan.missing.some((item) => item.startsWith("Monthly bills with no price: Insurance, Wages.")));
  assert.equal("Total needed" in rowsOf(plan, "Money needed to open"), false);
  assert.equal("Total a month" in rowsOf(plan, "Monthly bills"), false);

  const priced = (lines) => lines.map((line) => ({ ...line, amount: line.amount ?? 0 }));
  const done = buildBusinessPlan({ ...empty, budget: { ...costs, one_time: priced(costs.one_time), monthly: priced(costs.monthly) } });
  assert.equal(done.missing.some((item) => item.includes("no price")), false);
  assert.equal(rowsOf(done, "Money needed to open").Permits, "$0.00");
  assert.equal(rowsOf(done, "Money needed to open")["Total needed"], "$23,500.00"); // 20,000 + 2,000 + 3 x 500
  assert.equal(rowsOf(done, "Monthly bills")["Total a month"], "$500.00");
});

test("blank cash cushion, surprises and loan rate are called out", () => {
  const plan = buildBusinessPlan({
    ...empty, budget: { ...budget, one_time: [{ label: "Truck", amount: 40000 }], contingency_percent: null, reserve_months: null, loan_rate_percent: null },
  });
  for (const words of ["for surprises", "months of bills", "interest rate"]) assert.ok(plan.missing.some((item) => item.includes(words)), words);
  assert.equal(JSON.stringify(plan).includes("null"), false);
  assert.ok("Total so far, not the full cost" in rowsOf(plan, "Money needed to open"));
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

test("cash the owner has not entered is not printed as zero", () => {
  const plan = buildBusinessPlan({ ...empty, budget: { ...budget, own_cash: null } });
  assert.equal(rowsOf(plan, "Where the money comes from")["Owner's cash"], "Not entered yet");
});
