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
