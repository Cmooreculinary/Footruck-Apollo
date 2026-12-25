export const CATEGORIES = [
  ["federal", "Federal"], ["state", "State"], ["health", "Health department"],
  ["fire", "Fire"], ["city", "City"], ["county", "County"],
];
export const STATUSES = [["pending", "Not started"], ["in_progress", "Applied or booked"], ["complete", "Approved"]];

// Common US requirements to ask about. Offered as a starting point, never counted as done.
export const COMMON_REQUIREMENTS = [
  { name: "Employer Identification Number (EIN)", category: "federal" },
  { name: "Sales tax permit", category: "state" },
  { name: "Business license", category: "city" },
  { name: "Mobile food vendor permit", category: "city" },
  { name: "Health department plan review and permit", category: "health" },
  { name: "Commissary agreement", category: "health" },
  { name: "Food handler or manager certificate", category: "health" },
  { name: "Fire inspection (hood, suppression, propane)", category: "fire" },
];

export const localDate = (date = new Date()) => [
  date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0"),
].join("-");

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
