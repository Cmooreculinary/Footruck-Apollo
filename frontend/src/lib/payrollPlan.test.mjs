import test from "node:test";
import assert from "node:assert/strict";
import { formatDuration, parseHours, parseRate, readCrew, restorePayrollDraft, summarizeCrew, weekPay } from "./payrollPlan.mjs";

const member = {
  id: "a",
  name: "  Prep cook  ",
  rate: "18.75",
  hours: ["8:30", "8", "", "8:15", "", "7:30", "4:05"],
};

test("weekly schedule uses seven days and calculates wages from whole minutes and cents", () => {
  const { schedule, totals } = readCrew([member]);
  assert.deepEqual(schedule, [
    { name: "Prep cook", hourly_rate_cents: 1875, daily_minutes: [510, 480, 0, 495, 0, 450, 245] },
  ]);
  assert.equal(totals.minutes, 2180);
  assert.equal(totals.wages, 68125);
  assert.equal(formatDuration(2180), "36:20");
});

test("hours past 40 in a week are paid at time and a half", () => {
  // 46:45 at $16.50 = 40 x 16.50 + 6.75 x 24.75 = 660 + 167.0625
  assert.deepEqual(weekPay(2805, 1650), { minutes: 2805, wages: 82706, overtimeMinutes: 405, overtimeExtra: 5568 });
  assert.equal(weekPay(2400, 1650).wages, 66000);
  assert.equal(weekPay(2400, 1650).overtimeMinutes, 0);
  const schedule = [{ hourly_rate_cents: 1650, daily_minutes: [480, 510, 480, 615, 720, 0, 0] }, { hourly_rate_cents: 725, daily_minutes: [20, 0, 0, 0, 0, 0, 0] }];
  assert.equal(summarizeCrew(schedule).wages, 82706 + 242);
});

test("hours can be typed as 8, 8.5 or 8:30, and 830 is explained", () => {
  for (const [text, minutes] of [["8", 480], ["8.5", 510], ["8,5", 510], ["8:30", 510], ["", 0], ["24:00", 1440], [".5", 30], ["8.", 480]]) {
    assert.equal(parseHours(text).minutes, minutes, text);
  }
  assert.match(parseHours("830").error, /type 8:30/);
  for (const bad of ["24:01", "25", "8:60", "-1", "8h", "9-5", "2e1", ":30"]) assert.ok(parseHours(bad).error, bad);
  assert.equal(parseRate("$15").cents, 1500);
  assert.equal(parseRate("15,50").cents, 1550);
  for (const bad of ["", "-1", "1.234", "10000", "abc"]) assert.ok(parseRate(bad).error, bad);
});

test("a bad box never blanks the other people's totals", () => {
  const good = { id: "b", name: "Jo", rate: "10", hours: ["5", "", "", "", "", "", ""] };
  const bad = { ...member, rate: "", hours: ["830", "8", "", "", "", "", ""] };
  const read = readCrew([good, bad]);
  assert.equal(read.schedule, null);
  assert.equal(read.totals.wages, 5000);
  assert.equal(read.totals.minutes, 300 + 480);
  assert.equal(read.people[1].wages, null);
  assert.equal(read.badHours, 1);
  assert.equal(read.unpaid, 1);
  assert.deepEqual(Object.keys(read.problems).sort(), ["a:0", "a:rate"]);
});

test("reload restores the exact minutes and rates and rejects a legacy sample", () => {
  const { schedule } = readCrew([member]);
  const draft = restorePayrollDraft({ schema_version: 2, location: "Event truck", crew_schedule: schedule });
  assert.equal(draft.location, "Event truck");
  assert.deepEqual(readCrew(draft.crew).schedule, schedule);
  assert.throws(() => restorePayrollDraft({ location: "Sample", crew_schedule: [] }), /Unsupported/);
});
