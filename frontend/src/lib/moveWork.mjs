// Moving work saved on this device into the account, at sign-up, sign-in or later from Account.
// Each thing moves on its own and leaves the device only once the account has it (or the person
// chose the account's version), so one refusal or a lost connection loses nothing.
import { getPaintById } from "../config/paintCatalog.js";
import { TRUCK_UPGRADES } from "../config/upgrades.js";
import { vehicleById } from "../config/vehicles.js";
import { same } from "./drafts.mjs";
import { formatMoney } from "./numbers.mjs";
import { summarizeCrew } from "./payrollPlan.mjs";
import { STATUSES, formatDate } from "./permits.mjs";
import { GROUPS } from "./planSteps.mjs";

const EQUIPMENT_BUILD = "Equipment Build";
const nameKey = (value) => String(value ?? "").trim().toLowerCase();
// "$4,500" for round sums, "$2.60" otherwise.
const money = (value) => formatMoney(Number(value || 0)).replace(/\.00$/, "");
const count = (number, one, many = `${one}s`) => `${number} ${number === 1 ? one : many}`;
const oldestFirst = (items) => [...items].sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
const last = (items) => oldestFirst(items).at(-1);

// What matters when asking "is this the same?": not ids or dates, and null means not filled in.
const content = (record) => Object.fromEntries(Object.entries(record || {}).filter(([key, value]) => (
  value !== null && value !== undefined
  && !["id", "created_at", "updated_at", "completed_at", "user_id"].includes(key)
)));
const alike = (a, b) => same(content(a), content(b));
const only = (record, keys) => Object.fromEntries(keys.map((key) => [key, record[key]]));

const BREAK_EVEN_FIELDS = [
  "name", "fixed_expenses", "avg_menu_price", "avg_cost_per_plate", "operating_days", "avg_customers_per_day",
  "break_even_units", "projected_sales", "net_profit", "fixed_costs", "plate_costs",
];
const PERMIT_FIELDS = ["name", "category", "status", "due_date", "notes"];
const PRACTICE_FIELDS = ["scenario_id", "selected_answer", "is_correct", "progress_percent", "revenue", "satisfaction"];

const DESCRIBE = {
  design: (design) => [
    design.business_name ? `"${design.business_name}"` : "No name yet",
    vehicleById[design.base_model]?.name, design.paint_id && getPaintById(design.paint_id)?.name,
  ].filter(Boolean).join(", "),
  kitchen: (layout) => `${count(layout.equipment.length, "piece")}${layout.estimated_cost ? `, ${money(layout.estimated_cost)}` : ""}`,
  equipment: (batch) => `${count(batch.ingredients.reduce((sum, item) => sum + (Number(item.quantity) || 1), 0), "piece")}, ${money(batch.total_batch_cost)}`,
  recipe: (recipe) => `${count(recipe.ingredients.length, "ingredient")}, ${money(recipe.cost_per_serving)} a serving`,
  customers: (profile) => profile.archetypes.map((group) => GROUPS[group] || group).join(", ") || "No groups picked",
  dish: (dish) => dish.name || "No name yet",
  breakEven: (plan) => `Fixed costs ${money(plan.fixed_expenses)}, price ${money(plan.avg_menu_price)}`,
  payroll: (plan) => `${count(plan.crew_schedule.length, "person", "people")}, ${money(summarizeCrew(plan.crew_schedule).wages / 100)} a week`,
  permit: (permit) => [Object.fromEntries(STATUSES)[permit.status], permit.due_date && formatDate(permit.due_date)].filter(Boolean).join(", due "),
  checklist: (list) => `${count(list.done.length, "step")} checked${list.launch_date ? `, opening ${formatDate(list.launch_date)}` : ""}`,
  practice: (answers) => `${answers.length} answered, ${answers.filter((item) => item.is_correct).length} right`,
};

/** ", saved Dec 27 at 10:42 PM", to tell two versions apart. Empty when we do not know. */
export const savedWhen = (record) => {
  const date = new Date(record?.updated_at || record?.created_at || NaN);
  if (Number.isNaN(date.getTime())) return "";
  return `, saved ${date.toLocaleDateString("en-US", { month: "short", day: "numeric" })} at ${date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`;
};

/** Everything saved on a device, one entry per thing a person would recognize. */
export const listWork = (data) => {
  const items = [];
  const add = (kind, label, record, extra) => items.push({
    id: `${kind}:${record?.id ?? label}`, kind, label, record, ...(record && { detail: DESCRIBE[kind]?.(record) }), ...extra,
  });
  const design = last(data.truck_designs);
  if (design) add("design", "Truck design", design);
  const kitchen = last(data.kitchen_layouts);
  if (kitchen) add("kitchen", "Kitchen layout", kitchen);
  const equipment = last(data.scaled_batches.filter((batch) => batch.recipe_name === EQUIPMENT_BUILD));
  if (equipment) add("equipment", "Equipment list", equipment);
  const customers = last(data.customer_profiles);
  if (customers) add("customers", "Your customers", customers);
  const dish = last(data.dishes);
  if (dish) add("dish", "Signature dish", dish);
  for (const recipe of oldestFirst(data.recipes)) add("recipe", `Recipe: ${recipe.name}`, recipe);
  for (const batch of oldestFirst(data.scaled_batches).filter((item) => item.recipe_name !== EQUIPMENT_BUILD)) {
    add("batch", `Scaled batch: ${batch.recipe_name}, ${batch.target_servings} servings`, batch);
  }
  for (const plan of oldestFirst(data.break_even_scenarios)) add("breakEven", `Break-even: ${plan.name}`, plan);
  for (const plan of oldestFirst(data.payroll_plans)) add("payroll", `Payroll: ${plan.location}`, plan);
  for (const permit of oldestFirst(data.permits)) add("permit", `Permit: ${permit.name}`, permit);
  const checklist = data.launch_checklists[0];
  if (checklist && (checklist.done.length || checklist.launch_date)) add("checklist", "Launch checklist", checklist);
  const trained = data.training_progress.filter((item) => item.completed);
  if (trained.length) {
    add("training", "Crew training marks", undefined, { records: trained, detail: `${count(trained.length, "topic")} done` });
  }
  if (data.simulation_progress.length) {
    add("practice", "Day One practice answers", undefined, {
      records: data.simulation_progress, detail: DESCRIBE.practice(data.simulation_progress),
    });
  }
  return items;
};

// What the account already has, read only for the kinds found on the device.
const readAccount = async (api, kinds) => {
  const wanted = {
    design: () => api.getLatestTruckDesign(),
    kitchen: () => api.getLatestKitchenLayout(),
    batches: () => api.getScaledBatches(),
    customers: () => api.getLatestCustomerProfile(),
    dish: () => api.getLatestDish(),
    recipe: () => api.getRecipes(),
    breakEven: () => api.getBreakEvenScenarios(),
    payroll: () => api.getPayrollPlans(),
    permit: () => api.getPermits(),
    checklist: () => api.getLaunchChecklist(),
    training: () => api.getTrainingProgress(),
    practice: () => api.getSimulationProgress(),
  };
  const account = {};
  for (const kind of new Set(kinds.map((name) => (name === "equipment" || name === "batch" ? "batches" : name)))) {
    account[kind] = await wanted[kind]();
  }
  return account;
};

/**
 * What would happen to each thing: "add" it, drop it because the account has the "same", or ask the
 * person to "choose" because the account has a different one. Changes nothing.
 */
export const planMove = async (api, data) => {
  const items = listWork(data);
  const account = await readAccount(api, items.map((item) => item.kind));
  const takenPermits = new Set();
  const single = (item, theirs) => {
    if (!theirs) return { ...item, action: "add" };
    if (alike(item.record, theirs)) return { ...item, action: "same" };
    return { ...item, action: "choose", theirs, theirDetail: DESCRIBE[item.kind](theirs), when: savedWhen(item.record), theirWhen: savedWhen(theirs) };
  };
  const room = {};
  const planned = items.map((item) => {
    const { kind, record } = item;
    switch (kind) {
      case "design": case "kitchen": case "customers": case "dish":
        return single(item, account[kind]);
      case "equipment":
        return single(item, account.batches.find((batch) => batch.recipe_name === EQUIPMENT_BUILD));
      case "batch":
        return { ...item, action: account.batches.some((batch) => alike(batch, record)) ? "same" : "add" };
      case "recipe":
        return single(item, account.recipe.find((other) => nameKey(other.name) === nameKey(record.name)));
      case "breakEven":
        return single(item, account.breakEven.find((other) => nameKey(other.name) === nameKey(record.name)));
      case "payroll":
        return single(item, account.payroll.find((other) => nameKey(other.location) === nameKey(record.location)));
      case "permit": {
        const matches = account.permit.filter((other) => !takenPermits.has(other.id)
          && other.category === record.category && nameKey(other.name) === nameKey(record.name));
        const theirs = matches.find((other) => alike(other, record)) || matches[0];
        if (theirs) takenPermits.add(theirs.id);
        return single(item, theirs);
      }
      case "checklist": {
        const theirs = account.checklist;
        if (!theirs.done.length && !theirs.launch_date) return { ...item, action: "add" };
        const equal = same([...theirs.done].sort(), [...record.done].sort()) && (theirs.launch_date || null) === record.launch_date;
        return equal ? { ...item, action: "same" }
          : { ...item, action: "choose", theirs, theirDetail: DESCRIBE.checklist(theirs) };
      }
      case "training": {
        const done = new Set(account.training.filter((other) => other.completed).map((other) => other.module_id));
        const missing = item.records.filter((other) => !done.has(other.module_id));
        return { ...item, records: missing, action: missing.length ? "add" : "same" };
      }
      case "practice": {
        const theirs = new Map(account.practice.map((other) => [other.scenario_id, other]));
        const differs = item.records.some((other) => theirs.has(other.scenario_id)
          && theirs.get(other.scenario_id).selected_answer !== other.selected_answer);
        const missing = item.records.filter((other) => !theirs.has(other.scenario_id));
        if (differs) return { ...item, action: "choose", theirDetail: DESCRIBE.practice(account.practice) };
        return { ...item, records: missing, action: missing.length ? "add" : "same" };
      }
      default:
        return { ...item, action: "add" };
    }
  });
  return planned.map((item) => {
    const limit = LIMITS[item.kind];
    if (!limit || item.action !== "add") return item;
    room[item.kind] ??= limit.kept - limit.have(account);
    room[item.kind] -= 1;
    return room[item.kind] >= 0 ? item
      : { ...item, action: "full", reason: `Your account already keeps ${limit.kept} ${limit.what}. Delete one to move this.` };
  });
};

// Practice money comes first: the server refuses a design with upgrades the account does not own.
const buyMissing = async (api, ids) => {
  if (!ids.length) return;
  const wallet = await api.getWallet();
  const missing = wallet.upgrades.filter((upgrade) => ids.includes(upgrade.id) && !upgrade.owned);
  const short = missing.reduce((sum, upgrade) => sum + upgrade.cost, 0) - wallet.balance;
  // Checked up front, so nothing is spent on a design that could not be saved anyway.
  if (short > 0 && !wallet.pro) {
    throw Object.assign(new Error(`Your account needs ${short.toLocaleString("en-US")} more practice money for this design's upgrades.`), { status: 409 });
  }
  for (const upgrade of missing) await api.buyUpgrade(upgrade.id);
};

// The account keeps only the newest of these, so adding past the limit would push out its oldest.
const LIMITS = {
  breakEven: { kept: 20, have: (account) => account.breakEven.length, what: "break-even scenarios" },
  batch: {
    kept: 20, have: (account) => account.batches.filter((item) => item.recipe_name !== EQUIPMENT_BUILD).length, what: "scaled batches",
  },
};

const SEND = {
  design: async (api, { record }) => {
    await buyMissing(api, TRUCK_UPGRADES.filter((upgrade) => upgrade.used(record)).map((upgrade) => upgrade.id));
    await api.saveTruckDesign(content(record));
  },
  kitchen: (api, { record }) => api.saveKitchenLayout(content(record)),
  equipment: (api, { record }) => api.saveScaledBatch(content(record)),
  batch: (api, { record }) => api.saveScaledBatch(content(record)),
  customers: (api, { record }) => api.saveCustomerProfile(content(record)),
  dish: (api, { record }) => api.saveDish(content(record)),
  recipe: (api, { record, action }) => api.saveRecipe(content(record), { replace: action === "choose" }),
  breakEven: (api, { record }) => api.saveBreakEvenScenario(only(record, BREAK_EVEN_FIELDS)),
  payroll: (api, { record }) => api.savePayrollPlan(only(record, ["location", "crew_schedule"])),
  permit: (api, { record, action, theirs }) => (action === "choose"
    ? api.updatePermit(theirs.id, { ...only(record, PERMIT_FIELDS), due_date: record.due_date ?? null })
    : api.savePermit(only(record, PERMIT_FIELDS))),
  checklist: (api, { record }) => api.saveLaunchChecklist({ done: record.done, launch_date: record.launch_date }),
  training: async (api, { records }) => {
    for (const item of records) await api.saveTrainingProgress(only(item, ["module_id", "module_title", "completed"]));
  },
  practice: async (api, { records }) => {
    for (const item of records) await api.saveSimulationProgress(only(item, PRACTICE_FIELDS));
  },
};

const takeOff = (store, { kind, record }) => {
  const byId = (item) => item.id === record.id;
  const drop = {
    design: () => store.drop("truck_designs"),
    kitchen: () => store.drop("kitchen_layouts"),
    equipment: () => store.drop("scaled_batches", (item) => item.recipe_name === EQUIPMENT_BUILD),
    batch: () => store.drop("scaled_batches", byId),
    customers: () => store.drop("customer_profiles"),
    dish: () => store.drop("dishes"),
    recipe: () => store.drop("recipes", byId),
    breakEven: () => store.drop("break_even_scenarios", (item) => nameKey(item.name) === nameKey(record.name)),
    payroll: () => store.drop("payroll_plans", (item) => nameKey(item.location) === nameKey(record.location)),
    permit: () => store.drop("permits", byId),
    checklist: () => store.drop("launch_checklists"),
    training: () => store.drop("training_progress"),
    practice: () => store.drop("simulation_progress"),
  };
  drop[kind]();
};

/**
 * Carries out a plan. choices: { [item.id]: "device" | "account" } for items to "choose"; one with
 * no choice stays on the device. newAccount also re-buys every upgrade bought on the device.
 * Returns { moved, waiting, failed: [{ label, reason }] }.
 */
export const moveWork = async (api, store, plan, { choices = {}, newAccount = false } = {}) => {
  const result = { moved: [], waiting: [], failed: [] };
  const stopped = (error) => error.sessionEnded || !(error.status || error.device);
  let upgradesMoved = true;
  try {
    if (newAccount) {
      try {
        await buyMissing(api, Object.keys(store.read().wallet?.owned || {}));
      } catch (error) {
        upgradesMoved = false;
        result.failed.push({ label: "Truck upgrades", reason: error.message });
        if (stopped(error)) throw error;
      }
    }
    for (const item of plan) {
      const choice = choices[item.id];
      if (item.action === "full") {
        result.failed.push({ label: item.label, reason: item.reason });
        continue;
      }
      if (item.action === "choose" && !choice) {
        result.waiting.push(item);
        continue;
      }
      const send = item.action === "add" || (item.action === "choose" && choice === "device");
      try {
        if (send) await SEND[item.kind](api, item);
        takeOff(store, item);
        if (send) result.moved.push(item.label);
      } catch (error) {
        result.failed.push({ label: item.label, reason: error.message });
        if (stopped(error)) throw error;
      }
    }
    // The pretend money on this device has done its job once no design here needs it.
    const data = store.read();
    if (upgradesMoved && data.wallet && !data.truck_designs.length) store.drop("wallet");
  } catch (error) {
    if (!result.failed.length) result.failed.push({ label: "Your work on this device", reason: error.message });
  }
  return result;
};

// One move at a time, so a sign-up cannot send the same work twice.
let queue = Promise.resolve();
export const oneAtATime = (task) => {
  const run = queue.then(task);
  queue = run.catch(() => {});
  return run;
};

/** Reads both sides and moves everything that needs no choice. */
export const moveDeviceWork = (api, store, options) => oneAtATime(async () => {
  if (!store.hasWork()) return { plan: [], moved: [], waiting: [], failed: [] };
  const plan = await planMove(api, store.read());
  return { plan, ...await moveWork(api, store, plan, options) };
});
