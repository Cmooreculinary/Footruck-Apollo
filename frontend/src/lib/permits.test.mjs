import test from "node:test";
import assert from "node:assert/strict";
import { COMMON_REQUIREMENTS, CATEGORIES, localDate, summarizePermits } from "./permits.mjs";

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
