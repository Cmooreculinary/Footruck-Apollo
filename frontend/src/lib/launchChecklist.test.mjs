import assert from "node:assert/strict";
import test from "node:test";
import { LAUNCH_PHASES, applyChange, createChecklistSaver, daysUntil, launchProgress, toolProgress } from "./launchChecklist.mjs";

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

test("a tick that cannot be saved drops out, and the others stay", async () => {
  let online = true;
  let server = { done: [], launch_date: null };
  const saver = createChecklistSaver(async (tap) => {
    if (!online) throw new Error("offline");
    server = applyChange(server, tap);
    return server;
  });
  saver.loaded(server);
  const first = saver.change({ check: ["spot"] });
  assert.deepEqual(saver.shown().done, ["spot"]); // shown at once
  assert.equal(await first, null);
  online = false;
  const lost = saver.change({ check: ["maps"] });
  assert.deepEqual(saver.shown().done, ["spot", "maps"]);
  assert.equal((await lost).message, "offline");
  assert.deepEqual(saver.shown().done, ["spot"]);
});

test("a tick keeps what another phone changed meanwhile", async () => {
  let server = { done: ["spot"], launch_date: "2027-04-10" };
  const saver = createChecklistSaver(async (tap) => { server = applyChange(server, tap); return server; });
  saver.loaded(server);
  server = { done: [], launch_date: "2027-05-01" }; // the other phone
  await saver.change({ check: ["maps"] });
  assert.deepEqual(saver.shown(), { done: ["maps"], launch_date: "2027-05-01" });
});

test("leaving the page sends every tick that is still waiting", () => {
  const sent = [];
  const saver = createChecklistSaver((tap) => { sent.push(tap); return new Promise(() => {}); });
  saver.loaded({ done: [], launch_date: null });
  saver.change({ check: ["spot"] });
  saver.change({ launch_date: "2027-04-10" });
  sent.length = 0;
  saver.leave();
  assert.deepEqual(sent, [{ check: ["spot"] }, { launch_date: "2027-04-10" }]);
});
