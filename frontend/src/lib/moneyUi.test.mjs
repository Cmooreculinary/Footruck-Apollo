import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { exampleValue } from "./breakEven.mjs";
import { breakEvenPdf } from "./pdf/breakEvenPdf.js";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const screens = ["pages/BreakEvenAnalyzer.jsx", "pages/PayrollPlanning.jsx", "pages/StartupBudget.jsx"].map(read);

test("the money screens use a cook's words and claim nothing was filed in a plan", () => {
  for (const source of screens) {
    assert.doesNotMatch(source, /Contribution Margin|COGS|P&L|Unit Economics|saved to your business plan|Save to Business Plan/i);
    assert.doesNotMatch(source, /pdfExport|html2canvas|getElementById\("break-even-report"\)/);
    assert.doesNotMatch(source, /type="number"|parseFloat/);
  }
});

test("money tools work signed out, and the real budget says it is coming before anything else", () => {
  const [breakEven, payroll, budget] = screens;
  for (const source of [breakEven, payroll]) assert.doesNotMatch(source, /signInPath|to="\/login"/);
  assert.match(budget, /Coming soon/);
  assert.match(budget, /to="\/payroll"/);
  assert.match(budget, /to="\/kitchen-outfitter"/);
  assert.match(budget, /Loan payment before interest/);
});

test("the Break-Even PDF is one page", async () => {
  const font = (name) => readFileSync(new URL(`../../public/fonts/NotoSans-${name}.subset.ttf`, import.meta.url)).toString("base64");
  const value = exampleValue();
  value.bills.push({ id: "own-1", label: "Phở cart storage", amount: 40 });
  const doc = await breakEvenPdf({ ...value, bills: value.bills.map((bill) => ({ ...bill, amount: bill.amount ?? 25 })) }, "Weekday", {
    fonts: { regular: font("Regular"), bold: font("Bold") },
  });
  assert.equal(doc.finish().getNumberOfPages(), 1);
});
