import test from "node:test";
import assert from "node:assert/strict";
import { crewPayCounted } from "./breakEven.mjs";
import { toolProgress } from "./launchChecklist.mjs";
import { crewPayDiffers, minutesHint, monthlyPay } from "./payrollPlan.mjs";
import { EXAMPLE_MARK, planSteps, stepAfter } from "./planSteps.mjs";

const TODAY = "2026-12-28";
const step = (summary, id) => planSteps(summary, TODAY).find((item) => item.id === id);

test("each step leads to the next one, and other tools lead nowhere", () => {
  assert.equal(stepAfter("/paint-shop").path, "/target-customer");
  assert.equal(stepAfter("/payroll").path, "/launch-checklist");
  assert.equal(stepAfter("/launch-checklist"), undefined);
  assert.equal(stepAfter("/scaling-prep"), undefined);
});

test("our example recipe is not the owner's first recipe", () => {
  const recipe = (name, count = 1) => step({ recipes: { count, name, cost_per_serving: 2.6 } }, "recipe");
  assert.equal(recipe(`Smoked Brisket Tacos${EXAMPLE_MARK}`).done, false);
  assert.equal(recipe(`Smoked Brisket Tacos${EXAMPLE_MARK}`).result, "Smoked Brisket Tacos (example), $2.60 a serving");
  assert.equal(recipe("Birria").done, true);
  assert.equal(recipe(`Smoked Brisket Tacos${EXAMPLE_MARK}`, 2).done, true);
});

test("a week of pay as a month, and whether Break-Even counts it", () => {
  assert.equal(monthlyPay(120525), 5222.75);
  const summary = (crewPay, plans = 1) => ({
    break_even: { break_even_units: 560, operating_days: 20, crew_pay: crewPay }, payroll: { weekly_cents: 120525, people: 2, plans },
  });
  assert.equal(crewPayDiffers(summary(3200)), true);
  assert.equal(crewPayDiffers(summary(0)), true); // listed bills, none for crew
  assert.equal(crewPayDiffers(summary(5222.75)), false);
  assert.equal(crewPayDiffers(summary(5223)), false); // rounded by hand
  assert.equal(crewPayDiffers(summary(null)), false); // one total: nobody can tell
  assert.equal(crewPayDiffers(summary(3200, 2)), false); // which truck is it for?
  assert.equal(crewPayDiffers({}), false);
  assert.equal(crewPayDiffers(null), false);
  assert.equal(step(summary(3200), "break-even").result, "28 plates a day, but Payroll has other crew pay");
  assert.equal(toolProgress(summary(3200), TODAY)["/break-even"], "28 plates a day cover your costs. Payroll has other crew pay, so check it");
  assert.equal(step(summary(5222.75), "break-even").result, "28 plates a day");
});

test("crew pay is found in a saved plan's bills", () => {
  assert.equal(crewPayCounted({ fixed_costs: [{ label: "Insurance", amount: 5 }, { label: "Crew wages", amount: 2400 }] }), 2400);
  assert.equal(crewPayCounted({ fixed_costs: [{ label: "Insurance", amount: 5 }] }), 0);
  assert.equal(crewPayCounted({ fixed_costs: null }), null);
  assert.equal(crewPayCounted(undefined), null);
});

test("several locations and versions are counted together or named", () => {
  assert.equal(step({ payroll: { weekly_cents: 249125, people: 3, plans: 2 } }, "crew").result, "3 people in 2 places, $2,491 a week");
  assert.equal(step({ payroll: { weekly_cents: 249125, people: 1, plans: 1 } }, "crew").result, "1 person, $2,491 a week");
  const plan = { break_even_units: 380, operating_days: 20, name: "Festival" };
  assert.equal(step({ break_even: { ...plan, versions: 2 } }, "break-even").result, "19 plates a day (Festival)");
  assert.equal(step({ break_even: { ...plan, versions: 1 } }, "break-even").result, "19 plates a day");
});

test("hours typed like a clock are pointed out", () => {
  assert.equal(minutesHint("8.20"), "8.20 counts as 8:12. For 8 hours 20 minutes, type 8:20.");
  assert.match(minutesHint("8,45"), /type 8:45/);
  for (const plain of ["8", "8.5", "8.25", "8.50", "8:20", "", null, "8.7", "abc", "8.75"]) assert.equal(minutesHint(plain), "", String(plain));
});
