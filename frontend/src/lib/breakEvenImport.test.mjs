import assert from "node:assert/strict";
import test from "node:test";
import { readBreakEvenFile, splitCsvLine } from "./breakEvenImport.mjs";

test("a spreadsheet with dollar signs and commas inside quotes is read correctly", () => {
  const csv = '\uFEFFScenario Name,Fixed Expenses,Menu Price,Cost Per Plate,Operating Days,Customers Per Day\r\n"Tacos, downtown","$4,500",14.5,4.25,40,65.9\r\n';
  assert.deepEqual(readBreakEvenFile("numbers.CSV", csv), {
    name: "Tacos, downtown", fixed_expenses: 4500, avg_menu_price: 14.5, avg_cost_per_plate: 4.25,
    operating_days: 31, avg_customers_per_day: 65,
  });
});

test("empty cells keep their place and doubled quotes are kept", () => {
  assert.deepEqual(splitCsvLine('a,,"say ""hi""", b '), ["a", "", 'say "hi"', "b"]);
  assert.deepEqual(splitCsvLine(",x"), ["", "x"]);
});

test("a blank or negative number is left out instead of becoming zero", () => {
  assert.deepEqual(readBreakEvenFile("a.csv", "fixed_expenses,avg_menu_price,operating_days\n,-3,20"), { operating_days: 20 });
});

test("JSON works, and a file with nothing useful says so", () => {
  assert.deepEqual(readBreakEvenFile("a.json", '[{"fixed_expenses": 0}]'), { fixed_expenses: 0 });
  for (const [name, text] of [["a.csv", "color,size\nred,4"], ["a.csv", ""], ["a.json", "[]"], ["a.json", "null"]]) {
    assert.throws(() => readBreakEvenFile(name, text), /No numbers were recognized/, text);
  }
});
