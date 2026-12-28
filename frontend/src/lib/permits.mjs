export const CATEGORIES = [
  ["federal", "Federal"], ["state", "State"], ["health", "Health department"],
  ["fire", "Fire"], ["city", "City"], ["county", "County"],
];
export const STATUSES = [["pending", "Not started"], ["in_progress", "Applied or booked"], ["complete", "Approved"]];

// Common US requirements to ask about. Offered as a starting point, never counted as done.
export const COMMON_REQUIREMENTS = [
  { name: "Employer Identification Number (EIN)", category: "federal", help: "EIN: your business's tax number from the IRS, free at irs.gov." },
  { name: "Sales tax permit", category: "state", help: "Lets you collect sales tax and send it to your state." },
  { name: "Business license", category: "city", help: "Your city or county's permission to run a business." },
  { name: "Mobile food vendor permit", category: "city", help: "Permission to sell food from a truck in a city or county." },
  { name: "Health department plan review and permit", category: "health", help: "The health department checks your truck plans and your truck before you serve food." },
  { name: "Commissary agreement", category: "health", help: "Written proof you may use a licensed kitchen for prep, water and waste." },
  { name: "Food handler or manager certificate", category: "health", help: "Shows that you or your crew passed a food safety course or test." },
  { name: "Fire inspection (hood, suppression, propane)", category: "fire", help: "A fire official checks your hood, its built-in fire system and your propane." },
];

export const localDate = (date = new Date()) => [
  date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0"),
].join("-");

const dayNumber = (iso) => Date.parse(`${iso}T00:00:00Z`) / 86400000;

/** "2027-01-05" as "Jan 5, 2027". */
export const formatDate = (iso) => {
  const time = Date.parse(`${iso}T00:00:00Z`);
  return Number.isNaN(time) ? iso : new Date(time).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
};

/** Why a typed date cannot be used, or "". Empty is fine. `earliest` defaults to the year 2000. */
export const dateProblem = (value, today = localDate(), earliest = "2000-01-01") => {
  if (!value) return "";
  const time = Date.parse(`${value}T00:00:00Z`);
  if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== value) return "That is not a real date.";
  if (value < earliest) return `Pick a date after ${formatDate(earliest)}. Check the year.`;
  const latest = `${Number(today.slice(0, 4)) + 10}${today.slice(4)}`;
  if (value > latest) return "That is more than 10 years away. Check the year.";
  return "";
};

/** "past", "today", "week" (the next 7 days) or null. Approved and undated entries are never due. */
export const dueState = (permit, today = localDate()) => {
  if (!permit.due_date || permit.status === "complete") return null;
  const days = dayNumber(permit.due_date) - dayNumber(today);
  if (days < 0) return "past";
  if (days === 0) return "today";
  return days <= 7 ? "week" : null;
};

export const DUE_LABELS = { past: "Past due", today: "Due today", week: "Due this week" };

// Past due, then soonest date (which is one order by date), then no date, then approved.
const group = (permit) => (permit.status === "complete" ? 2 : permit.due_date ? 0 : 1);
export const sortPermits = (permits) => [...permits].sort((a, b) => (
  group(a) - group(b)
  || String(a.due_date || "").localeCompare(String(b.due_date || ""))
  || a.name.localeCompare(b.name)
));

export const summarizePermits = (permits, today = localDate()) => {
  const approved = permits.filter((permit) => permit.status === "complete").length;
  const open = permits.filter((permit) => permit.status !== "complete");
  const dated = open.filter((permit) => permit.due_date);
  return {
    total: permits.length,
    approved,
    open: open.length,
    overdue: dated.filter((permit) => permit.due_date < today).length,
    upcoming: dated.filter((permit) => permit.due_date >= today).length,
    percent: permits.length ? Math.round((approved / permits.length) * 100) : 0,
  };
};
