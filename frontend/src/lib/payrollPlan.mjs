import { parseAmount } from "./numbers.mjs";

export const PAYROLL_PLAN_VERSION = 2;
export const MAX_CREW_MEMBERS = 50;
export const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
// Federal rule: time and a half past 40 hours in a week (dol.gov/agencies/whd/overtime).
export const OVERTIME_AFTER_MINUTES = 40 * 60;
export const OVERTIME_URL = "https://www.dol.gov/agencies/whd/overtime";

export function formatDuration(minutes) {
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
export const formatWages = (cents) => usd.format(cents / 100);

// "8", "8.5", "8,5" or "8:30". Returns { minutes } or { error }.
export function parseHours(value) {
  const text = String(value ?? "").trim();
  if (text === "") return { minutes: 0 };
  const clock = /^(\d{1,2}):([0-5]\d)$/.exec(text);
  const decimal = /^(\d{1,2}([.,]\d{0,2})?|[.,]\d{1,2})$/.test(text);
  if (clock || decimal) {
    const minutes = clock ? Number(clock[1]) * 60 + Number(clock[2]) : Math.round(Number(text.replace(",", ".")) * 60);
    if (minutes <= 1440) return { minutes };
  }
  // "830" is most likely 8:30 without the colon.
  const run = /^(\d{1,2})([0-5]\d)$/.exec(text);
  if (run && Number(run[1]) <= 24 && Number(text) > 24) return { error: `${text} is more than a day has. For ${run[1]} hours ${run[2]} minutes, type ${run[1]}:${run[2]}.` };
  return { error: "Type hours up to 24, like 8, 8.5 or 8:30." };
}

/** "8.20" is read as 8.2 hours. When it looks like hours and minutes, says how to type those. Else "". */
export function minutesHint(value) {
  const [, hours, minutes] = /^(\d{1,2})[.,]([0-5]\d)$/.exec(String(value ?? "").trim()) || [];
  if (!minutes || ["00", "25", "50"].includes(minutes)) return "";
  return `${value.trim()} counts as ${formatDuration(parseHours(value).minutes)}. For ${hours} hours ${Number(minutes)} minutes, type ${hours}:${minutes}.`;
}

// Dollars an hour, as typed. Returns { cents } or { error }.
export function parseRate(value) {
  const { value: dollars, error } = parseAmount(value, { min: 0, max: 9999.99, required: true });
  if (error) return { error: String(value ?? "").trim() ? error : "Enter the hourly pay." };
  const cents = Math.round(dollars * 100);
  if (Math.abs(dollars * 100 - cents) > 1e-6) return { error: "Use dollars and cents, like 16.50." };
  return { cents };
}

/** One person's week, in minutes and cents. Hours past 40 are paid at time and a half. */
export function weekPay(minutes, rateCents) {
  const overtimeMinutes = Math.max(0, minutes - OVERTIME_AFTER_MINUTES);
  // Counted in half-cents-per-minute so the only rounding is to the cent, at the end.
  const wages = Math.floor(((minutes - overtimeMinutes) * rateCents * 2 + overtimeMinutes * rateCents * 3 + 60) / 120);
  const straight = Math.floor((minutes * rateCents + 30) / 60);
  return { minutes, wages, overtimeMinutes, overtimeExtra: wages - straight };
}

/** A week of pay as a month, in dollars: 52 weeks shared over 12 months. */
export const monthlyPay = (weeklyCents) => Math.round((weeklyCents * 52) / 12) / 100;

/**
 * Break-Even counts other crew pay than Payroll comes to, so its answer is not right yet. Takes the
 * saved-work summary. With several crew plans we cannot know which one it is for, so it says nothing.
 */
export const crewPayDiffers = (summary) => {
  const { break_even: plan, payroll } = summary || {};
  return payroll?.plans === 1 && Number.isFinite(plan?.crew_pay) && Math.abs(monthlyPay(payroll.weekly_cents) - plan.crew_pay) >= 1;
};

const add = (totals, week) => ({
  minutes: totals.minutes + week.minutes,
  wages: totals.wages + week.wages,
  overtimeMinutes: totals.overtimeMinutes + week.overtimeMinutes,
  overtimeExtra: totals.overtimeExtra + week.overtimeExtra,
});
const NOTHING = { minutes: 0, wages: 0, overtimeMinutes: 0, overtimeExtra: 0 };

export const summarizeCrew = (schedule) => schedule.reduce(
  (totals, member) => add(totals, weekPay(member.daily_minutes.reduce((sum, day) => sum + day, 0), member.hourly_rate_cents)),
  NOTHING,
);

/**
 * Reads what is typed. A bad box only drops itself: everyone else still counts.
 * `problems` is keyed "<person id>:name", ":rate" or ":<day index>". `schedule` is null until there are none.
 */
export function readCrew(crew) {
  const problems = {};
  let totals = NOTHING;
  let unpaid = 0;
  const schedule = [];
  const people = crew.map((member) => {
    const minutes = member.hours.map((text, day) => {
      const read = parseHours(text);
      if (read.error) problems[`${member.id}:${day}`] = read.error;
      return read.minutes ?? 0;
    });
    const rate = parseRate(member.rate);
    if (rate.error) problems[`${member.id}:rate`] = rate.error;
    const name = member.name.trim();
    if (!name) problems[`${member.id}:name`] = "Add a name or nickname.";
    schedule.push({ name, hourly_rate_cents: rate.cents, daily_minutes: minutes });

    const worked = minutes.reduce((sum, day) => sum + day, 0);
    const week = weekPay(worked, rate.cents ?? 0);
    totals = add(totals, week);
    const noRate = rate.cents === undefined;
    if (noRate && worked) unpaid += 1;
    return { ...week, daily: minutes, wages: noRate ? null : week.wages, rateCents: rate.cents ?? null };
  });
  const badHours = Object.keys(problems).filter((key) => /:\d$/.test(key)).length;
  return { people, totals, problems, unpaid, badHours, schedule: Object.keys(problems).length ? null : schedule };
}

export function restorePayrollDraft(plan) {
  if (plan?.schema_version !== PAYROLL_PLAN_VERSION) throw new Error("Unsupported payroll plan format.");
  return {
    location: plan.location,
    crew: plan.crew_schedule.map((member, index) => ({
      id: String(index),
      name: member.name,
      rate: (member.hourly_rate_cents / 100).toFixed(2),
      hours: member.daily_minutes.map((minutes) => minutes === 0 ? "" : formatDuration(minutes)),
    })),
  };
}
