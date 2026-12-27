import test from "node:test";
import assert from "node:assert/strict";
import { formatDuration, readCrewSchedule, restorePayrollDraft, summarizeCrew } from "./payrollPlan.mjs";

const member = {
  name: "  Prep cook  ",
  rate: "18.75",
  hours: ["8:30", "8", "", "8:15", "", "7:30", "4:05"],
};

test("weekly schedule uses seven days and calculates base wages from whole minutes and cents", () => {
  const { schedule, error } = readCrewSchedule([member]);
  assert.equal(error, undefined);
  assert.deepEqual(schedule, [
    { name: "Prep cook", hourly_rate_cents: 1875, daily_minutes: [510, 480, 0, 495, 0, 450, 245] },
  ]);
  assert.deepEqual(summarizeCrew(schedule), { minutes: 2180, wages: 68125 });
  assert.equal(formatDuration(2180), "36:20");
});

test("rounds half cents up per crew member and permits clearing the plan", () => {
  const halfCent = { hourly_rate_cents: 30, daily_minutes: [1, 0, 0, 0, 0, 0, 0] };
  assert.deepEqual(summarizeCrew([halfCent, halfCent]), { minutes: 2, wages: 2 });
  assert.deepEqual(summarizeCrew([]), { minutes: 0, wages: 0 });
});

test("accepts 24 hours and zero pay, rejecting invalid boundaries and incomplete rows", () => {
  assert.deepEqual(readCrewSchedule([{ ...member, rate: "0", hours: ["24:00", "", "", "", "", "", ""] }]).schedule[0].daily_minutes,
    [1440, 0, 0, 0, 0, 0, 0]);
  for (const invalid of ["24:01", "8:60", "-1", "9.5", "2e1"]) {
    assert.match(readCrewSchedule([{ ...member, hours: [invalid, ...member.hours.slice(1)] }]).error, /Monday/);
  }
  for (const invalid of ["", "-0.01", "1.234", "10000", "3e2"]) {
    assert.match(readCrewSchedule([{ ...member, rate: invalid }]).error, /hourly rate/);
  }
  assert.match(readCrewSchedule([{ ...member, name: " " }]).error, /name or nickname/);
});

test("reload restores the exact minutes and rates and rejects a legacy sample", () => {
  const { schedule } = readCrewSchedule([member]);
  const draft = restorePayrollDraft({ schema_version: 2, location: "Event truck", crew_schedule: schedule });
  assert.equal(draft.location, "Event truck");
  assert.deepEqual(readCrewSchedule(draft.crew).schedule, schedule);
  assert.throws(() => restorePayrollDraft({ location: "Sample", crew_schedule: [] }), /Unsupported/);
});
