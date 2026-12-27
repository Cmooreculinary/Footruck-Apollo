import test from "node:test";
import assert from "node:assert/strict";
import { analyzeBreakEven, formatDollars } from "./breakEven.mjs";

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
