import assert from "node:assert/strict";
import test from "node:test";
import { exampleValue } from "./breakEven.mjs";
import { applyImport, readBreakEvenFile, splitCsvLine, templateCsv } from "./breakEvenImport.mjs";

const why = (result, what) => result.skipped.find((line) => line.what === what)?.why;

test("12,50 is read as 12.50, and dollar signs and thousands are understood", () => {
  const result = readBreakEvenFile("a.csv", '\uFEFFFixed Expenses,Menu Price,Cost Per Plate\r\n4500,"12,50","4,25"\r\n');
  assert.deepEqual(result.numbers, { total: 4500, price: 12.5, plate: 4.25 });
  const semi = readBreakEvenFile("a.csv", "Item;Amount\nPlate price;12,50\nInsurance;$1.250,00\nCard fee percent;2,9%\n");
  assert.deepEqual(semi.numbers, { price: 12.5, fee: 2.9 });
  assert.deepEqual(semi.bills, { insurance: 1250 });
});

test("a list of bills is read line by line, and permits keep their year", () => {
  const result = readBreakEvenFile("a.csv", "Item,Amount\nRent,800\nFuel,300\nPropane,150\nPermits (a year),1200\nVersion name,Festival\nRevenue,900");
  assert.deepEqual(result.bills, { parking: 800, fuel: 450, permits: 1200 });
  assert.equal(result.name, "Festival");
  assert.match(why(result, "Revenue"), /do not know this name/);
  assert.equal(readBreakEvenFile("a.csv", "Item,Amount\nPermits (a month),100").bills.permits, 1200);
  assert.match(why(readBreakEvenFile("a.csv", "Item,Amount\nPermits,100\nInsurance,5"), "Permits"), /year or a month/);
});

test("what cannot be read is listed with the reason, never guessed", () => {
  const result = readBreakEvenFile("a.csv", "Item,Amount\nPlate price,-3\nDays open per month,40\nCustomers per day,6.5\nFood cost per plate,abc\nPackaging per plate,\nInsurance,4,50\nOther,9");
  assert.deepEqual(result.numbers, {});
  assert.deepEqual(result.bills, { other: 9 });
  assert.equal(result.skipped.length, 6);
  assert.match(why(result, "Insurance"), /comma split/);
  assert.match(why(result, "Packaging per plate"), /Left blank/);
  const wide = readBreakEvenFile("a.csv", "Menu Price,Operating Days\n12,20\n13,21");
  assert.deepEqual(wide.numbers, { price: 12, days: 20 });
  assert.match(wide.skipped[0].why, /first row/);
});

test("files that hold nothing say so in plain words", () => {
  for (const [name, text] of [["a.csv", ""], ["a.json", "[]"], ["a.json", "null"], ["a.csv", "Item,Amount\nPlate price,abc"]]) {
    assert.throws(() => readBreakEvenFile(name, text), /Nothing in that file could be read/, text);
  }
  // A wrong file is named as one, without repeating what is in it.
  for (const text of ["color,size\nred,4", `<html>${"secret ".repeat(500)}</html>`]) {
    assert.throws(() => readBreakEvenFile("a.csv", text), (error) => /does not look like our template/.test(error.message) && error.message.length < 200, text.slice(0, 20));
  }
  assert.throws(() => readBreakEvenFile("a.json", "{bad"), (error) => /could not be read/.test(error.message) && !/position|JSON/.test(error.message));
  assert.throws(() => readBreakEvenFile("a.xlsx", "PK\u0003\u0004"), /Excel/);
  assert.deepEqual(readBreakEvenFile("a.json", '[{"fixed_expenses": 0}]').numbers, { total: 0 });
  assert.deepEqual(splitCsvLine('a,,"say ""hi""", b '), ["a", "", 'say "hi"', "b"]);
});

test("using a file never mixes example numbers with real ones", () => {
  const next = applyImport(exampleValue(), readBreakEvenFile("a.csv", "Item,Amount\nPlate price,11\nInsurance,200"));
  assert.equal(next.price, 11);
  assert.equal(next.food, null);
  assert.deepEqual(next.examples, {});
  assert.deepEqual(next.bills.filter((bill) => bill.amount !== null).map((bill) => [bill.id, bill.amount]), [["insurance", 200]]);
});

test("the template can be filled in and read back", () => {
  const filled = templateCsv().split("\r\n").map((line, index) => (index && line && !line.startsWith("Version") ? `${line}5` : line)).join("\r\n");
  const result = readBreakEvenFile("t.csv", filled);
  assert.equal(Object.keys(result.numbers).length, 6);
  assert.equal(Object.keys(result.bills).length, 11);
  assert.deepEqual(result.skipped, []);
});
