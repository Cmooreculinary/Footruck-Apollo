import test from "node:test";
import assert from "node:assert/strict";
import {
  analyzeBreakEven, analyzeValue, answerFor, clearExamples, exampleValue, formatDollars, fromScenario, notCounted, plateCost,
  stillExample, toScenario,
} from "./breakEven.mjs";
import { readFileSync } from "node:fs";

const base = { fixedExpenses: 4500, avgMenuPrice: 14, avgCostPerPlate: 4.5, operatingDays: 20, avgCustomersPerDay: 65 };

test("break-even, profit and margin of safety match a hand calculation", () => {
  const result = analyzeBreakEven(base);
  assert.equal(result.contributionMargin, 9.5);
  assert.equal(result.breakEvenUnits, 474); // 4500 / 9.50 = 473.7
  assert.equal(result.platesPerDay, 24);
  assert.equal(result.projectedSales, 1300);
  assert.equal(result.netProfit, 7850); // 1300 * 9.50 - 4500
  assert.equal(result.marginOfSafety.toFixed(1), "63.5"); // (1300 - 474) / 1300
});

test("a plate sold at or below cost has no break-even point", () => {
  for (const avgCostPerPlate of [14, 15]) {
    const result = analyzeBreakEven({ ...base, avgCostPerPlate });
    assert.equal(result.breakEvenUnits, null);
    assert.equal(result.platesPerDay, null);
    assert.equal(result.marginOfSafety, null);
  }
  assert.equal(analyzeBreakEven({ ...base, avgCostPerPlate: 15 }).netProfit, -5800);
});

test("decimal prices do not add a phantom plate", () => {
  const result = analyzeBreakEven({ ...base, fixedExpenses: 1.1, avgMenuPrice: 0.3, avgCostPerPlate: 0.2 });
  assert.equal(result.breakEvenUnits, 11);
});

test("blank days or customers never produce NaN or Infinity", () => {
  for (const blank of [NaN, "", undefined, 0]) {
    const result = analyzeBreakEven({ ...base, operatingDays: blank, avgCustomersPerDay: blank });
    assert.equal(result.projectedSales, 0);
    assert.equal(result.platesPerDay, null);
    assert.equal(result.marginOfSafety, null);
    assert.equal(result.netProfit, -4500);
  }
});

test("sales below break-even give a negative margin of safety", () => {
  assert.ok(analyzeBreakEven({ ...base, avgCustomersPerDay: 10 }).marginOfSafety < 0);
});

test("losses keep their minus sign", () => {
  assert.equal(formatDollars(-5800), "-$5,800.00");
  assert.equal(formatDollars(7850), "$7,850.00");
});

const mine = {
  price: 13.5, food: 4.35, packaging: null, fee: null, days: 22, customers: 80, mode: "total", total: 6200,
  bills: fromScenario({ fixed_costs: [] }).bills, examples: {},
};

test("the answer is one sentence with the right count of plates", () => {
  const result = analyzeValue(mine);
  assert.equal(result.breakEvenUnits, 678); // 6200 / 9.15 = 677.6
  assert.equal(result.netProfit, 9904); // 1760 x 9.15 - 6200
  const answer = answerFor(mine);
  assert.equal(answer.headline, "Sell 31 plates a day to pay your bills.");
  assert.ok(answer.detail.join(" ").includes("$9,904 a month left"));
  assert.ok(answer.detail.join(" ").includes("drop 61%"));
  assert.match(answerFor({ ...mine, price: 4 }).headline, /as much as it sells for/);
  assert.match(answerFor({ ...mine, total: null }).headline, /Add your monthly bills/);
  assert.match(answerFor({ ...mine, price: null }).headline, /plate price/);
});

test("packaging and the card fee are part of what a plate costs", () => {
  const value = { ...mine, packaging: 0.4, fee: 3 };
  assert.equal(plateCost(value), 5.16); // 4.35 + 0.40 + 3% of 13.50 (0.405, to the cent 0.41)
  assert.equal(analyzeValue(value).breakEvenUnits, 744); // 6200 / 8.34 = 743.4
});

test("bills add up, permits by the year, and an old save with only a total still opens", () => {
  const value = fromScenario({
    avg_menu_price: 12, avg_cost_per_plate: 4, operating_days: 20, avg_customers_per_day: 30, fixed_expenses: 1100,
    fixed_costs: [{ label: "Insurance", amount: 1000 }, { label: "Permits and licenses", amount: 100 }, { label: "Music", amount: null }],
  });
  assert.equal(value.bills.find((bill) => bill.id === "permits").amount, 1200);
  const saved = toScenario(value, "Weekday");
  assert.equal(saved.fixed_expenses, 1100);
  assert.equal(saved.fixed_costs.length, 3);
  assert.equal(saved.break_even_units, 138);

  const old = fromScenario({ avg_menu_price: 14, avg_cost_per_plate: 4.5, fixed_expenses: 4500, operating_days: 20, avg_customers_per_day: 65 });
  assert.equal(old.mode, "total");
  assert.equal(toScenario(old, "x").fixed_expenses, 4500);
  assert.equal(toScenario(old, "x").fixed_costs, null);
  assert.equal(analyzeValue(old).breakEvenUnits, 474);
});

test("examples are marked until changed, and can all be emptied", () => {
  const example = exampleValue();
  assert.ok(stillExample(example).includes("plate price"));
  assert.equal(toScenario(example, "x").fixed_expenses, 5230); // permits 1200 a year is 100 of it
  const cleared = clearExamples({ ...example, price: 9, examples: { ...example.examples, price: undefined } });
  assert.equal(cleared.food, null);
  assert.equal(cleared.bills.every((bill) => bill.amount === null), true);
  assert.deepEqual(stillExample(cleared), []);
});

test("what is left out is said plainly", () => {
  const items = notCounted(mine).join(". ");
  for (const words of ["Income tax", "sales tax", "own pay", "Packaging", "Card fees"]) assert.ok(items.includes(words), words);
});

test("a price with a half cent follows the half-up rule", () => {
  const typed = analyzeBreakEven({ fixedExpenses: 1000, avgMenuPrice: 37.285, avgCostPerPlate: 18.66, operatingDays: 20, avgCustomersPerDay: 10 });
  assert.equal(typed.contributionMargin, 18.63);
  const value = { mode: "total", total: 1000, price: 37.285, food: 15.466, packaging: 2.675, fee: 1.4, days: 20, customers: 10 };
  assert.equal(plateCost(value), 18.66);
  assert.equal(analyzeValue(value).contributionMargin, 18.63);
});

test("amounts typed to the cent are unchanged by the half-up rule", () => {
  const every = Array.from({ length: 20001 }, (_, k) => k);
  const larger = Array.from({ length: 2000 }, (_, i) => 20001 + i * 499999).concat(1000000000);
  const changed = every.concat(larger).filter((k) => {
    const { contributionMargin } = analyzeBreakEven({ fixedExpenses: 1000, avgMenuPrice: k / 100, avgCostPerPlate: 0, operatingDays: 20, avgCustomersPerDay: 10 });
    return Math.round(contributionMargin * 100) !== k || contributionMargin !== k / 100;
  });
  assert.deepEqual(changed.slice(0, 5), []);
});

// The same file the server's test reads (backend/tests/test_money_cases.py), so the two cannot drift apart.
const shared = JSON.parse(readFileSync(new URL("../../../backend/tests/break_even_cases.json", import.meta.url), "utf8")).cases;

test("the screen gives the answers the server gives, for amounts typed with a half cent too", () => {
  assert.ok(shared.length >= 200);
  for (const item of shared) {
    const result = analyzeBreakEven({
      fixedExpenses: Number(item.fixed), avgMenuPrice: Number(item.price), avgCostPerPlate: Number(item.cost),
      operatingDays: item.days, avgCustomersPerDay: item.customers,
    });
    assert.deepEqual([result.breakEvenUnits, result.projectedSales, result.netProfit], [item.units, item.sales, item.profit_cents / 100], JSON.stringify(item));
  }
});
