import { DAY_ORDER } from "./dayOne.mjs";
import { crewPayDiffers } from "./payrollPlan.mjs";
import { formatDate } from "./permits.mjs";

// Steps to work through before opening day. Each id is saved, so do not rename one.
export const LAUNCH_PHASES = [
  {
    id: "tease", title: "Get ready", when: "About a month out",
    items: [
      { id: "paperwork", label: "Permits and inspections are moving", to: "/paper-trail" },
      { id: "costs", label: "I know how many plates cover my costs", to: "/break-even" },
      { id: "spot", label: "I have permission for my first spot" },
      { id: "social", label: "My truck has a page people can follow" },
      { id: "maps", label: "My truck is on the map apps" },
    ],
  },
  {
    id: "soft", title: "Soft launch", when: "About a week out",
    items: [
      { id: "crew", label: "My crew has been trained", to: "/crew-quarters" },
      { id: "friends", label: "I cooked the full menu for friends and family" },
      { id: "register", label: "I tested the card reader and cash drawer" },
      { id: "timing", label: "I timed how long an order takes" },
      { id: "feedback", label: "I wrote down what to fix, and fixed it" },
    ],
  },
  {
    id: "open", title: "Grand opening", when: "Opening day",
    items: [
      { id: "documents", label: "Permits and insurance papers are in the truck" },
      { id: "stock", label: "Food, propane, water, and change are stocked", to: "/scaling-prep" },
      { id: "announce", label: "I posted where and when we open" },
      { id: "practice", label: "I practiced a rush", to: "/day-one" },
    ],
  },
];

const ALL_IDS = LAUNCH_PHASES.flatMap((phase) => phase.items.map((item) => item.id));

export const launchProgress = (done) => {
  const checked = new Set(done);
  return { total: ALL_IDS.length, done: ALL_IDS.filter((id) => checked.has(id)).length };
};

/** Whole days from today to the opening date. Both dates are YYYY-MM-DD. Null when no date is set. */
export const daysUntil = (date, today) =>
  date ? Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000) : null;

// The crew reminder list. The ids are saved with people's ticks.
export const TRAINING_TOPICS = [
  { id: 1, title: "Cold storage temperature checks", description: "Show each crew member how, when and where to check and log cold storage temperatures." },
  { id: 2, title: "Cleaning and sanitizing", description: "Show each crew member your cleaning schedule and how to mix sanitizer from the product label." },
  { id: 3, title: "Greeting customers", description: "Agree on how the window greets people and takes an order." },
  { id: 4, title: "Unhappy customers", description: "Agree on who decides about remakes and refunds." },
];

const permitLine = (permits, today) => {
  if (!permits?.total) return "No permits listed yet";
  const open = permits.due_dates || [];
  const late = open.filter((date) => date < today).length;
  const next = open.find((date) => date >= today);
  const approved = `${permits.approved} of ${permits.total} permits approved`;
  if (late) return `${approved}. ${late} past due`;
  return next ? `${approved}. Next date: ${formatDate(next)}` : approved;
};

const breakEvenLine = (summary) => {
  const result = summary.break_even;
  if (!result) return "Not worked out yet";
  const { break_even_units: units, operating_days: days } = result;
  if (units === null || units === undefined) return "Your price does not cover the plate cost yet";
  const answer = days > 0 ? `${Math.ceil(units / days)} plates a day cover your costs` : `${units} plates a month cover your costs`;
  const which = result.versions > 1 && result.name ? ` (${result.name})` : "";
  return crewPayDiffers(summary) ? `${answer}. Payroll has other crew pay, so check it` : answer + which;
};

/** What each tool already shows, by the page a step links to. `summary` is apiClient.getSummary(). */
export const toolProgress = (summary, today) => {
  if (!summary) return {};
  const { practice } = summary;
  return {
    "/paper-trail": permitLine(summary.permits, today),
    "/break-even": breakEvenLine(summary),
    "/crew-quarters": `${Math.min(summary.training?.done || 0, TRAINING_TOPICS.length)} of ${TRAINING_TOPICS.length} topics done`,
    "/day-one": practice?.answered
      ? `${practice.answered} of ${DAY_ORDER.length} questions answered, ${practice.right} best moves`
      : "Not practiced yet",
  };
};

/** What one tap changes: { check: [ids], uncheck: [ids], launch_date }. */
export const applyChange = (plan, { check = [], uncheck = [], ...rest }) => ({
  ...plan, ...rest, done: [...new Set([...plan.done, ...check])].filter((id) => !uncheck.includes(id)),
});

/**
 * Saves each tap on its own, one after another, so two phones never undo each other's ticks.
 * `send(change)` stores it and resolves to the whole list. `shown()` is what the screen should show:
 * what is stored, plus the taps still on their way. A tap that could not be saved drops out of it.
 */
export const createChecklistSaver = (send) => {
  let stored;
  let waiting = [];
  let queue = Promise.resolve();
  const shown = () => waiting.reduce(applyChange, stored);
  return {
    settled: () => queue,
    shown,
    loaded(plan) { stored = plan; },
    /** Resolves to null, or to the error when the tap could not be saved. */
    change(tap) {
      waiting = [...waiting, tap];
      queue = queue.then(async () => {
        try {
          stored = await send(tap);
          return null;
        } catch (error) {
          return error;
        } finally {
          waiting = waiting.filter((item) => item !== tap);
        }
      });
      return queue;
    },
    /** The page is closing: send what is still waiting without queuing behind anything. */
    leave() {
      for (const tap of waiting) Promise.resolve(send(tap)).catch(() => {});
    },
  };
};
