import test from "node:test";
import assert from "node:assert/strict";
import { COMMON_REQUIREMENTS, CATEGORIES, dateProblem, dueState, formatDate, localDate, sortPermits, summarizePermits } from "./permits.mjs";

test("a new account shows no progress, applications or deadlines", () => {
  assert.deepEqual(summarizePermits([], "2026-06-01"), {
    total: 0, approved: 0, open: 0, overdue: 0, upcoming: 0, percent: 0,
  });
});

test("only approved permits count as progress, and late ones are flagged", () => {
  const summary = summarizePermits([
    { status: "complete", due_date: "2026-01-01" },
    { status: "in_progress", due_date: "2026-05-31" },
    { status: "in_progress", due_date: "2026-06-01" },
    { status: "pending", due_date: null },
  ], "2026-06-01");
  assert.deepEqual(summary, { total: 4, approved: 1, open: 3, overdue: 1, upcoming: 1, percent: 25 });
});

test("dates use the owner's own calendar day", () => {
  assert.equal(localDate(new Date(2026, 0, 5, 23, 30)), "2026-01-05");
});

test("suggested requirements use categories the server accepts and carry no status", () => {
  const accepted = CATEGORIES.map(([id]) => id);
  for (const item of COMMON_REQUIREMENTS) {
    assert.ok(accepted.includes(item.category), item.name);
    assert.equal("status" in item, false);
  }
});

test("the list reads past due, soonest, undated, then approved", () => {
  const list = [
    { name: "approved", status: "complete", due_date: "2026-01-01" },
    { name: "undated", status: "pending", due_date: null },
    { name: "later", status: "pending", due_date: "2026-09-01" },
    { name: "late", status: "pending", due_date: "2026-05-01" },
    { name: "soon", status: "in_progress", due_date: "2026-06-03" },
  ];
  assert.deepEqual(sortPermits(list).map((permit) => permit.name), ["late", "soon", "later", "undated", "approved"]);
  assert.deepEqual(sortPermits(list).map((permit) => dueState(permit, "2026-06-01")), ["past", "week", null, null, null]);
  assert.equal(dueState({ status: "pending", due_date: "2026-06-01" }, "2026-06-01"), "today");
  assert.equal(dueState({ status: "pending", due_date: "2026-06-08" }, "2026-06-01"), "week");
  assert.equal(dueState({ status: "pending", due_date: "2026-06-09" }, "2026-06-01"), null);
});

test("dates read plainly and wrong years are refused", () => {
  assert.equal(formatDate("2027-01-05"), "Jan 5, 2027");
  assert.equal(dateProblem("", "2026-06-01"), "");
  assert.equal(dateProblem("2000-01-01", "2026-06-01"), "");
  assert.equal(dateProblem("2036-06-01", "2026-06-01"), "");
  for (const bad of ["1999-12-31", "0202-03-01", "2036-06-02", "9999-12-31", "2027-02-30"]) {
    assert.ok(dateProblem(bad, "2026-06-01"), bad);
  }
});

test("every suggestion says what it is", () => {
  for (const item of COMMON_REQUIREMENTS) assert.ok(item.help, item.name);
});
