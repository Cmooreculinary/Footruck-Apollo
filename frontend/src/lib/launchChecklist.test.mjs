import assert from "node:assert/strict";
import test from "node:test";
import { LAUNCH_PHASES, createChecklistSaver, daysUntil, launchProgress, toolProgress } from "./launchChecklist.mjs";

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

test("each step shows what its tool already holds", () => {
  const lines = toolProgress({
    permits: { total: 5, approved: 2, due_dates: ["2026-05-01", "2026-07-01"] },
    break_even: { break_even_units: 500, operating_days: 20 },
    training: { done: 4 },
    practice: { answered: 3, right: 2 },
  }, "2026-06-01");
  assert.equal(lines["/paper-trail"], "2 of 5 permits approved. 1 past due");
  assert.equal(lines["/break-even"], "25 plates a day cover your costs");
  assert.equal(lines["/crew-quarters"], "4 of 4 topics done");
  assert.equal(lines["/day-one"], "3 of 11 questions answered, 2 best moves");
  assert.equal(toolProgress({}, "2026-06-01")["/crew-quarters"], "0 of 4 topics done");
  assert.deepEqual(toolProgress(null, "2026-06-01"), {});
});

test("a tick that cannot be saved goes back to what is stored", async () => {
  let online = true;
  const sent = [];
  const saver = createChecklistSaver(async (plan) => {
    if (!online) throw new Error("offline");
    sent.push(plan);
  });
  const start = { done: [] };
  saver.loaded(start);
  const one = { done: ["spot"] };
  assert.equal(await saver.change(one), null);
  online = false;
  const failures = await Promise.all([saver.change({ done: ["spot", "maps"] }), saver.change({ done: ["spot", "maps", "social"] })]);
  assert.equal(failures.filter(Boolean).length, 1);
  assert.equal(failures.find(Boolean).plan, one);
  assert.deepEqual(sent, [one]);
});

test("leaving the page sends a tick that is still waiting", () => {
  const sent = [];
  const saver = createChecklistSaver((plan) => { sent.push(plan); return new Promise(() => {}); });
  saver.loaded({ done: [] });
  saver.change({ done: ["spot"] });
  const newest = { done: ["spot", "maps"] };
  saver.change(newest);
  saver.leave();
  assert.equal(sent.at(-1), newest);
});
