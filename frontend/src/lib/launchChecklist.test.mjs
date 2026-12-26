import assert from "node:assert/strict";
import test from "node:test";
import { LAUNCH_PHASES, daysUntil, launchProgress } from "./launchChecklist.mjs";

test("launch progress counts only steps on the list, once each", () => {
  const { total } = launchProgress([]);
  assert.equal(launchProgress([]).done, 0);
  assert.equal(launchProgress(["social", "social", "not-a-step"]).done, 1);
  const ids = LAUNCH_PHASES.flatMap((phase) => phase.items.map((item) => item.id));
  assert.equal(new Set(ids).size, total);
  assert.equal(launchProgress(ids).done, total);
});

test("days until opening works across a clock change and past dates", () => {
  assert.equal(daysUntil("", "2027-03-01"), null);
  assert.equal(daysUntil("2027-03-20", "2027-03-10"), 10);
  assert.equal(daysUntil("2027-03-10", "2027-03-10"), 0);
  assert.equal(daysUntil("2027-03-09", "2027-03-10"), -1);
});
