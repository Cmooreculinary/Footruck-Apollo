export const PAYROLL_PLAN_VERSION = 2;
export const MAX_CREW_MEMBERS = 50;
export const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export function formatDuration(minutes) {
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
export const formatWages = (cents) => usd.format(cents / 100);

function parseMinutes(value) {
  if (value.trim() === "") return 0;
  const match = /^(\d{1,2})(?::([0-5]\d))?$/.exec(value.trim());
  if (!match) return null;
  const minutes = Number(match[1]) * 60 + Number(match[2] ?? 0);
  return minutes <= 1440 ? minutes : null;
}

function parseRate(value) {
  const match = /^(\d{1,4})(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

export function readCrewSchedule(crew) {
  const schedule = [];
  for (const [index, member] of crew.entries()) {
    const name = member.name.trim();
    const hourlyRateCents = parseRate(member.rate);
    const dailyMinutes = member.hours.map(parseMinutes);
    if (!name) return { error: `Enter a name or nickname for crew member ${index + 1}.` };
    if (hourlyRateCents === null) return { error: `Enter an hourly rate for crew member ${index + 1} in USD, from 0 to 9999.99.` };
    const invalidDay = dailyMinutes.indexOf(null);
    if (invalidDay >= 0) return { error: `Enter ${DAYS[invalidDay]} hours for crew member ${index + 1} as H:MM, between 0 and 24:00.` };
    schedule.push({ name, hourly_rate_cents: hourlyRateCents, daily_minutes: dailyMinutes });
  }
  return { schedule };
}

export function summarizeCrew(schedule) {
  return schedule.reduce((totals, member) => {
    const minutes = member.daily_minutes.reduce((sum, day) => sum + day, 0);
    const wages = Math.floor((minutes * member.hourly_rate_cents + 30) / 60);
    return { minutes: totals.minutes + minutes, wages: totals.wages + wages };
  }, { minutes: 0, wages: 0 });
}

export function restorePayrollDraft(plan) {
  if (plan?.schema_version !== PAYROLL_PLAN_VERSION) throw new Error("Unsupported payroll plan format.");
  return {
    location: plan.location,
    crew: plan.crew_schedule.map((member, index) => ({
      id: index,
      name: member.name,
      rate: (member.hourly_rate_cents / 100).toFixed(2),
      hours: member.daily_minutes.map((minutes) => minutes === 0 ? "" : formatDuration(minutes)),
    })),
  };
}
