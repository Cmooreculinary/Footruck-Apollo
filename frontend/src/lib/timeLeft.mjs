// What to tell someone about their free day or paid year. The server decides when it ends.
const DAY = 24 * 60 * 60 * 1000;

const when = (until, now) => {
  const end = new Date(until);
  if (end - now > 2 * DAY) return end.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  const time = end.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  const days = Math.round((new Date(end).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / DAY);
  return days === 0 ? `today at ${time}` : days === 1 ? `tomorrow at ${time}` : `${end.toLocaleDateString("en-US", { weekday: "long" })} at ${time}`;
};

/** A year can be bought once the current one has 30 days or less to go, the same as on the server. */
export const canBuyYear = (wallet, now = Date.now()) => wallet?.plan !== "year" || new Date(wallet.until) - now <= 30 * DAY;

/** { text, link, ended }, or null when there is nothing to say. */
export const timeNotice = (wallet, now = Date.now()) => {
  if (!wallet?.until) return null;
  // The screen may have been open since before the end.
  const ended = wallet.plan === "ended" || new Date(wallet.until) <= now;
  if (ended) return { ended, text: "Your time has run out. You can still see and download your work.", link: "Buy a year to keep going" };
  if (wallet.plan === "trial") return { ended, text: `Everything is free until ${when(wallet.until, now)}.`, link: "See the price" };
  return canBuyYear(wallet, now) ? { ended, text: `Your year ends ${when(wallet.until, now)}.`, link: "Add another year" } : null;
};

export const endDate = (until, now = Date.now()) => when(until, now);
