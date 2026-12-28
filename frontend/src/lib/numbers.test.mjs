import test from "node:test";
import assert from "node:assert/strict";
import { formatMoney, formatNumber, parseAmount, roundMoney } from "./numbers.mjs";

const value = (text, options) => parseAmount(text, options).value;

test("reads US and European numbers", () => {
  const cases = {
    "4": 4, "4.50": 4.5, "4,50": 4.5, "1,5": 1.5, "12,50": 12.5, "0,125": 0.125, "1,2345": 1.2345,
    "1,234": 1234, "1,234,567": 1234567, "1,234.50": 1234.5, "1.234,50": 1234.5, "1.234.567,8": 1234567.8,
    "1.234": 1.234, "12.": 12, "12,": 12, ".5": 0.5, ",5": 0.5, "007": 7, "1 234,50": 1234.5,
    "1 234": 1234, "  42  ": 42,
  };
  for (const [text, expected] of Object.entries(cases)) {
    assert.deepEqual(parseAmount(text), { value: expected, error: null }, JSON.stringify(text));
  }
});

test("accepts currency signs and minus signs", () => {
  assert.equal(value("$5,200"), 5200);
  assert.equal(value("$ 4.50"), 4.5);
  assert.equal(value("4,50 €"), 4.5);
  assert.equal(value("-5"), -5);
  assert.equal(value("−5"), -5);
  assert.equal(value("-$5.25"), -5.25);
  assert.equal(value("$-5"), -5);
  assert.ok(Object.is(value("-0"), 0));
});

test("refuses what is not one clear number", () => {
  for (const text of ["abc", "12abc", "1e9", "1.2.3", "1..2", "1,2,3", "12,34.5", "1,234,5.6", "4 5", "5-", "--5", "-", "$", ".", ",", "Infinity", "NaN", "0x10", "10%", "5/2"]) {
    const result = parseAmount(text);
    assert.equal(result.value, null, JSON.stringify(text));
    assert.equal(result.error, "Type a number, like 4.50.", JSON.stringify(text));
  }
});

test("reads the fractions cooks write", () => {
  const cases = { "1/2": 0.5, "1 1/2": 1.5, "½": 0.5, "1½": 1.5, "2 ¼": 2.25, "3-3/4": 3.75, "1⁄8": 0.125, " 0/4 ": 0 };
  for (const [text, value] of Object.entries(cases)) assert.deepEqual(parseAmount(text), { value, error: null }, text);
  for (const text of ["1/0", "1/2/3", "1/2 1", "½½", "/2", "1/"]) assert.equal(parseAmount(text).value, null, text);
  assert.equal(parseAmount("1/2", { whole: true }).error, "Type a whole number, like 4.");
});

test("an empty box is not zero, and only an error when required", () => {
  for (const text of ["", "   ", null, undefined]) {
    assert.deepEqual(parseAmount(text), { value: null, error: null });
    assert.deepEqual(parseAmount(text, { required: true }), { value: null, error: "Enter a number." });
  }
  assert.equal(value(0), 0);
});

test("huge numbers, whole numbers and limits get plain messages", () => {
  assert.equal(value("1000000000000"), 1e12);
  assert.equal(parseAmount("1000000000001").error, "That number is too big.");
  assert.equal(parseAmount("9".repeat(400)).error, "That number is too big.");
  assert.equal(value("12.0", { whole: true }), 12);
  assert.deepEqual(parseAmount("2.5", { whole: true }), { value: null, error: "Type a whole number, like 4." });
  assert.deepEqual(parseAmount("-1", { min: 0 }), { value: null, error: "Use 0 or more." });
  assert.deepEqual(parseAmount("150", { max: 100 }), { value: null, error: "Use 100 or less." });
  assert.deepEqual(parseAmount("0", { min: 1, max: 1000 }), { value: null, error: "Use a number from 1 to 1,000." });
  assert.equal(value("100", { min: 0, max: 100 }), 100);
});

test("money rounds to the cent, half up", () => {
  assert.equal(roundMoney(1.005), 1.01);
  assert.equal(roundMoney(2.675), 2.68);
  assert.equal(roundMoney(4.5 * 0.595), 2.68);
  assert.equal(roundMoney(0.1 + 0.2), 0.3);
  assert.equal(roundMoney(1.0049), 1);
  assert.equal(roundMoney(-1.005), -1.01);
  assert.ok(Object.is(roundMoney(-0.001), 0));
  assert.equal(formatMoney(1234.5), "$1,234.50");
  assert.equal(formatMoney(1.005), "$1.01");
  assert.equal(formatMoney(-5), "-$5.00");
  assert.equal(formatMoney(-0.001), "$0.00");
  assert.equal(formatMoney("7"), "$7.00");
  for (const nothing of [null, undefined, "", NaN, Infinity, "abc"]) assert.equal(formatMoney(nothing), "—");
});

test("numbers never show a real amount as zero", () => {
  assert.equal(formatNumber(1234.5), "1,234.5");
  assert.equal(formatNumber(2.345678), "2.35");
  assert.equal(formatNumber(0.004), "0.004");
  assert.equal(formatNumber(0), "0");
  assert.equal(formatNumber(-0), "0");
  assert.equal(formatNumber(1.23456, { maximumFractionDigits: 3 }), "1.235");
  assert.equal(formatNumber(null), "—");
});
