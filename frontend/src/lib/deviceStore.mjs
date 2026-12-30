// Work saved in this browser for someone who is not signed in. It answers the same calls as the
// server (backend/server.py), with the same shapes, limits and rules, so screens need not care
// which one is keeping the work.
import { STARTING_CAPITAL, TRUCK_UPGRADES } from "../config/upgrades.js";
import { crewPayCounted } from "./breakEven.mjs";
import { summarizeCrew } from "./payrollPlan.mjs";

export const DEVICE_KEY = "apollo.device.v1";
export const SIGN_IN_NEEDED = "Sign in to save or load your work";
export const STORE_FULL = "This browser is out of space, so nothing was saved. Delete something you saved on this device, then save again.";
export const STORE_BLOCKED = "This browser will not let the app keep your work, so nothing was saved. Turn off private browsing or allow site data, then try again.";
export const STORE_DAMAGED = "The work saved on this device could not be read, so nothing was changed. Open Account to download a copy or erase it.";

export const CHANGED_ELSEWHERE = "This was changed in another tab after you opened it here.";

const BACKUP_APP = "foodtruck-apollo";
const EQUIPMENT_BUILD = "Equipment Build";
const KEPT_VERSIONS = 5;
const KEPT_BATCHES = 20;
const KEPT_SCENARIOS = 20;
const MAX_SAVED_ITEMS = 100;
const PAYROLL_PLAN_VERSION = 2;
const MAX_BODY_BYTES = 512_000;
const MAX_UPLOAD_BYTES = 4_000_000;

const LISTS = [
  "truck_designs", "kitchen_layouts", "recipes", "scaled_batches", "customer_profiles", "dishes",
  "break_even_scenarios", "permits", "launch_checklists", "training_progress", "simulation_progress", "payroll_plans",
];
const empty = () => ({ ...Object.fromEntries(LISTS.map((name) => [name, []])), wallet: null });

export class DeviceError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
    this.device = true;
  }
}

const refuse = (status, message) => { throw new DeviceError(status, message); };

// Two tabs share this browser's store. See `base` in api.js.
const refuseIfChanged = (current, query) => {
  const base = query.get("base");
  if (base === null || !current || current.created_at === base) return;
  throw Object.assign(new DeviceError(412, CHANGED_ELSEWHERE), { savedAt: current.created_at });
};

// ---------------- the server's field rules ----------------

const LABELS = { new_password: "New password", data_url: "File", batch_yield: "Servings" };
const label = (field) => LABELS[field] || (field ? field[0].toUpperCase() + field.slice(1).replaceAll("_", " ") : "What was sent");
const wrong = (field) => refuse(422, `${label(field)} is not filled in correctly.`);
const limit = (field, words, value) => refuse(422, `${label(field)} must be ${words} ${value.toLocaleString("en-US")}.`);

const text = ({ min, max, strip = false } = {}) => (value, field) => {
  if (typeof value !== "string") wrong(field);
  const result = strip ? value.trim() : value;
  if (min !== undefined && result.length < min) refuse(422, `${label(field)} is empty.`);
  if (max !== undefined && result.length > max) refuse(422, `${label(field)} can be at most ${max} characters.`);
  return result;
};
const number = ({ whole = false, ge, le } = {}) => (value, field) => {
  const result = typeof value === "string" && value.trim() ? Number(value) : value;
  if (typeof result !== "number" || !Number.isFinite(result) || (whole && !Number.isInteger(result))) wrong(field);
  if (ge !== undefined && result < ge) limit(field, "at least", ge);
  if (le !== undefined && result > le) limit(field, "at most", le);
  return result;
};
const int = (rules) => number({ ...rules, whole: true });
const bool = (value, field) => (typeof value === "boolean" ? value : wrong(field));
const oneOf = (...choices) => (value, field) => (choices.includes(value) ? value : wrong(field));
const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const dict = (value, field) => (isObject(value) ? value : wrong(field));
const list = (item, { min, max } = {}) => (value, field) => {
  if (!Array.isArray(value)) wrong(field);
  if (max !== undefined && value.length > max) refuse(422, `${label(field)} can hold at most ${max} entries.`);
  if (min !== undefined && value.length < min) wrong(field);
  return value.map((entry) => item(entry, field));
};
const shape = (fields, { extra = true } = {}) => (value, field) => {
  if (!isObject(value)) wrong(field);
  if (!extra) {
    const unknown = Object.keys(value).find((key) => !(key in fields));
    if (unknown) wrong(unknown);
  }
  const missing = Object.keys(fields).filter((key) => value[key] === undefined && !("fallback" in fields[key]));
  if (missing.length) refuse(422, missing.slice(0, 3).map((key) => `${label(key)} is missing.`).join(" "));
  const result = {};
  for (const [key, rule] of Object.entries(fields)) {
    if (value[key] === undefined) {
      result[key] = structuredClone(rule.fallback);
    } else if (value[key] === null && rule.nullable) result[key] = null;
    else result[key] = (rule.check || rule)(value[key], key);
  }
  return result;
};
const or = (fallback, check) => ({ check, fallback });
const maybe = (check) => ({ check, fallback: null, nullable: true });

const realDate = (value, field) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) wrong(field);
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) wrong(field);
  return value;
};

const money = number({ ge: 0, le: 100_000_000 });
const plateMoney = number({ ge: 0, le: 1_000_000 });
const DESIGN = shape({
  primary_color: text(), accent_color: text(), finish_type: text(), texture_type: maybe(text()), business_name: text(),
  base_model: maybe(text()), paint_id: maybe(int({ ge: 1, le: 30 })), split_pattern: maybe(text()), wrap_id: maybe(text()),
  wrap_opacity: maybe(number()), lettering_font: maybe(text()), lettering_color: maybe(text()), lettering_size: maybe(int()),
  lettering_x: maybe(number()), lettering_y: maybe(number()), lettering_outline: maybe(text()), letter_spacing: maybe(text()),
  awning: maybe(text()), awning_color: maybe(text()), lights_color: maybe(text()), signage_illuminated: maybe(bool),
  racing_stripe_color: maybe(text()), racing_stripe_width: maybe(text()), accessories: maybe(list(text())),
  logo_url: maybe(text()), logo_x: maybe(number()), logo_y: maybe(number()), logo_scale: maybe(number()),
  logo_rotation: maybe(number()), serving_window: maybe(text()), wheels: maybe(text()),
});
const RECIPE = shape({
  name: text(), prep_time: int({ ge: 0 }), cook_time: int({ ge: 0 }), batch_yield: int({ ge: 1 }),
  cost_per_serving: number({ ge: 0 }), ingredients: list(dict), steps: list(dict),
  waste_percent: or(5, number({ ge: 0, le: 100 })),
});
const CUSTOMER = shape({ archetypes: list(text()), age_range: list(int()), income_level: int() });
const DISH = shape({
  name: maybe(text()), narrative: text(), primary_component: text(), x_factor: text(), flavor_profiles: list(text()),
  status: or("draft", oneOf("draft", "published")),
});
const BREAK_EVEN = shape({
  name: or("Untitled Scenario", text()), fixed_expenses: number(), avg_menu_price: number(), avg_cost_per_plate: number(),
  operating_days: int(), avg_customers_per_day: int(), break_even_units: maybe(int()), projected_sales: int(),
  net_profit: number(), fixed_costs: maybe(list(shape({ label: text({ max: 120 }), amount: maybe(money) }), { max: 60 })),
  plate_costs: maybe(shape({ food: maybe(plateMoney), packaging: maybe(plateMoney), card_fee_percent: maybe(number({ ge: 0, le: 100 })) })),
});
const CATEGORIES = oneOf("federal", "state", "health", "fire", "city", "county");
const STATUSES = oneOf("pending", "in_progress", "complete");
const PERMIT = shape({
  name: text(), category: CATEGORIES, status: or("pending", STATUSES), due_date: maybe(text()), notes: or("", text()),
});
const PERMIT_CHANGES = { name: text({ strip: true, min: 1, max: 200 }), category: CATEGORIES, status: STATUSES, due_date: text(), notes: text() };
const KITCHEN = shape({
  interior: maybe(shape({ width: number({ ge: 12, le: 1200 }), depth: number({ ge: 12, le: 1200 }) })),
  truck_model: text({ min: 1, max: 80 }),
  equipment: list(shape({
    id: text({ max: 120 }), equipmentId: text({ max: 80 }), x: number(), y: number(), rotation: or(0, int()), place: maybe(oneOf("outside", "aside")),
  }), { max: 200 }),
  estimated_cost: maybe(number({ ge: 0 })),
});
const BATCH = shape({
  recipe_name: text(), target_servings: int(), total_batch_cost: number(), cost_per_unit: number(),
  prep_time_hours: number(), ingredients: list(dict),
});
const PAYROLL = shape({
  location: text({ strip: true, min: 1, max: 120 }),
  crew_schedule: list(shape({
    name: text({ strip: true, min: 1, max: 80 }), hourly_rate_cents: int({ ge: 0, le: 999_999 }),
    daily_minutes: list(int({ ge: 0, le: 1440 }), { min: 7, max: 7 }),
  }, { extra: false }), { max: 50 }),
}, { extra: false });
const TRAINING = shape({ module_id: int(), module_title: text(), completed: or(false, bool) });
const CHECKLIST = shape({ done: or([], list(text({ min: 1, max: 40 }), { max: 60 })), launch_date: maybe(realDate) });
const CHECKLIST_CHANGE = shape({
  check: or([], list(text({ min: 1, max: 40 }), { max: 60 })), uncheck: or([], list(text({ min: 1, max: 40 }), { max: 60 })),
  launch_date: maybe(realDate),
}, { extra: false });
const PRACTICE = shape({
  scenario_id: int(), selected_answer: text(), is_correct: bool, progress_percent: int(),
  revenue: or(0, number()), satisfaction: or(0, int()),
});

// ---------------- helpers ----------------

const nameKey = (value) => String(value ?? "").trim().toLowerCase();
const newId = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
const stamp = () => new Date().toISOString();
const record = (fields) => ({ id: newId(), ...fields, created_at: stamp() });
// Records are kept oldest first, so reversing before a stable sort lets the later of two equal times win.
const newestFirst = (items) => [...items].reverse().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
const latest = (items) => newestFirst(items)[0] ?? null;
const newestPerName = (items, field) => {
  const seen = new Set();
  return newestFirst(items).filter((item) => !seen.has(nameKey(item[field])) && seen.add(nameKey(item[field])));
};
const keepNewest = (items, keep, matches = () => true) => {
  const kept = new Set(newestFirst(items.filter(matches)).slice(0, keep));
  return items.filter((item) => !matches(item) || kept.has(item));
};
const baseWages = (member) => Math.floor((member.daily_minutes.reduce((a, b) => a + b, 0) * member.hourly_rate_cents + 30) / 60);
const payrollRecord = (input) => ({
  location: input.location,
  crew_schedule: input.crew_schedule,
  schema_version: PAYROLL_PLAN_VERSION,
  weekly_minutes: input.crew_schedule.reduce((sum, member) => sum + member.daily_minutes.reduce((a, b) => a + b, 0), 0),
  base_wages_cents: input.crew_schedule.reduce((sum, member) => sum + baseWages(member), 0),
});
const openWallet = () => ({
  balance: STARTING_CAPITAL,
  owned: {},
  history: [{ at: stamp(), label: "Free practice money to start", amount: STARTING_CAPITAL }],
});
const walletView = (wallet) => ({
  balance: wallet.balance,
  starting_capital: STARTING_CAPITAL,
  reviews: 0, // The chef panel needs an account.
  pro: false,
  upgrades: TRUCK_UPGRADES.map(({ id, name, cost }) => ({ id, name, cost, owned: id in wallet.owned })),
  history: [...wallet.history].reverse(),
});

export const summarize = (data) => {
  const design = latest(data.truck_designs);
  const kitchen = latest(data.kitchen_layouts);
  const equipment = latest(data.scaled_batches.filter((batch) => batch.recipe_name === EQUIPMENT_BUILD));
  const customers = latest(data.customer_profiles);
  const dish = latest(data.dishes);
  const recipes = newestFirst(data.recipes);
  const versions = newestPerName(data.break_even_scenarios, "name");
  const breakEven = versions[0];
  const crewPlans = newestPerName(data.payroll_plans, "location");
  const { permits, training_progress: training, simulation_progress: practice } = data;
  const checklist = data.launch_checklists[0];
  return {
    design: design && { vehicle: design.base_model, paint_id: design.paint_id, name: design.business_name },
    kitchen: kitchen && { pieces: kitchen.equipment.length, cost: kitchen.estimated_cost },
    equipment: equipment && { items: equipment.ingredients.reduce((sum, item) => sum + (Number(item.quantity) || 1), 0), cost: equipment.total_batch_cost },
    customers: customers && { groups: customers.archetypes },
    dish: dish && { name: dish.name },
    recipes: recipes.length ? { count: recipes.length, name: recipes[0].name, cost_per_serving: recipes[0].cost_per_serving } : null,
    break_even: breakEven ? {
      break_even_units: breakEven.break_even_units, operating_days: breakEven.operating_days, net_profit: breakEven.net_profit,
      crew_pay: crewPayCounted(breakEven), name: breakEven.name, versions: versions.length,
    } : null,
    // All trucks and locations together.
    payroll: crewPlans.length ? {
      weekly_cents: crewPlans.reduce((sum, plan) => sum + summarizeCrew(plan.crew_schedule).wages, 0),
      people: crewPlans.reduce((sum, plan) => sum + plan.crew_schedule.length, 0), plans: crewPlans.length,
    } : null,
    permits: permits.length ? {
      total: permits.length,
      approved: permits.filter((permit) => permit.status === "complete").length,
      due_dates: permits.filter((permit) => permit.status !== "complete" && permit.due_date).map((permit) => permit.due_date).sort(),
    } : null,
    checklist: checklist ? { done: checklist.done, launch_date: checklist.launch_date } : null,
    training: training.length ? { done: training.filter((item) => item.completed).length } : null,
    practice: practice.length ? { answered: practice.length, right: practice.filter((item) => item.is_correct).length } : null,
  };
};

// ---------------- routes ----------------

const remove = (data, collection, id, missing) => {
  if (!data[collection].some((item) => item.id === id)) refuse(404, missing);
  data[collection] = data[collection].filter((item) => item.id !== id);
  return { deleted: true };
};
const removeNamed = (data, collection, id, field, missing) => {
  const found = data[collection].find((item) => item.id === id) || refuse(404, missing);
  data[collection] = data[collection].filter((item) => nameKey(item[field]) !== nameKey(found[field]));
  return { deleted: true };
};

const writeRecipe = (data, input, id, query) => {
  const replace = query.get("replace") === "true";
  if (id) refuseIfChanged(data.recipes.find((item) => item.id === id) || refuse(404, "Recipe not found"), query);
  const fields = RECIPE(input);
  const same = data.recipes.filter((item) => item.id !== id && nameKey(item.name) === nameKey(fields.name));
  if (same.length && !replace) {
    refuse(409, `You already have a recipe called ${fields.name.trim()}. Replace it, or use another name.`);
  }
  if (!id && !same.length && data.recipes.length >= MAX_SAVED_ITEMS) {
    refuse(409, `You can keep ${MAX_SAVED_ITEMS} recipes. Delete one to add another.`);
  }
  const saved = { ...record(fields), ...(id && { id }) };
  data.recipes = [...data.recipes.filter((item) => item.id !== saved.id && !same.includes(item)), saved];
  return saved;
};

const buy = (data, upgradeId) => {
  const upgrade = TRUCK_UPGRADES.find((item) => item.id === upgradeId) || refuse(404, "That upgrade does not exist");
  const wallet = data.wallet || openWallet();
  if (!(upgradeId in wallet.owned)) {
    if (wallet.balance < upgrade.cost) {
      refuse(409, `You need ${(upgrade.cost - wallet.balance).toLocaleString("en-US")} more practice money for this upgrade`);
    }
    wallet.balance -= upgrade.cost;
    wallet.owned[upgradeId] = upgrade.cost;
    wallet.history.push({ at: stamp(), label: upgrade.name, amount: -upgrade.cost });
  }
  data.wallet = wallet;
  return walletView(wallet);
};

// [method, path, handler(data, { body, query, id })]. Handlers for anything but GET may change data.
const ROUTES = [
  ["POST", "truck-designs", (data, { body, query }) => {
    const fields = DESIGN(body);
    refuseIfChanged(latest(data.truck_designs), query);
    const owned = data.wallet?.owned || {};
    const missing = TRUCK_UPGRADES.filter((item) => item.used(fields) && !(item.id in owned)).map((item) => item.name);
    if (missing.length) refuse(403, `Buy these upgrades before saving them: ${missing.join(", ")}`);
    const saved = { ...record(fields), updated_at: stamp() };
    data.truck_designs = [saved];
    return saved;
  }],
  ["GET", "truck-designs", (data) => data.truck_designs],
  ["GET", "truck-designs/latest", (data) => latest(data.truck_designs)],

  ["POST", "kitchen-layouts", (data, { body, query }) => {
    const saved = record(KITCHEN(body));
    refuseIfChanged(latest(data.kitchen_layouts), query);
    data.kitchen_layouts = keepNewest([...data.kitchen_layouts, saved], KEPT_VERSIONS);
    return saved;
  }],
  ["GET", "kitchen-layouts/latest", (data) => latest(data.kitchen_layouts)],

  ["GET", "recipes", (data) => newestFirst(data.recipes).slice(0, MAX_SAVED_ITEMS)],
  ["GET", "recipes/latest", (data) => latest(data.recipes)],
  ["POST", "recipes", (data, { body, query }) => writeRecipe(data, body, null, query)],
  ["PUT", "recipes/:id", (data, { body, query, id }) => writeRecipe(data, body, id, query)],
  ["DELETE", "recipes/:id", (data, { id }) => remove(data, "recipes", id, "Recipe not found")],

  ...[["customer-profiles", "customer_profiles", CUSTOMER], ["dishes", "dishes", DISH]].flatMap(([path, collection, check]) => [
    ["POST", path, (data, { body, query }) => {
      const saved = record(check(body));
      refuseIfChanged(latest(data[collection]), query);
      if (collection === "dishes") saved.name ??= "";
      data[collection] = keepNewest([...data[collection], saved], KEPT_VERSIONS);
      return saved;
    }],
    ["GET", path, (data) => data[collection]],
    ["GET", `${path}/latest`, (data) => latest(data[collection])],
  ]),

  ["POST", "break-even", (data, { body, query }) => {
    const saved = record(BREAK_EVEN(body));
    const others = data.break_even_scenarios.filter((item) => nameKey(item.name) !== nameKey(saved.name));
    refuseIfChanged(latest(data.break_even_scenarios.filter((item) => !others.includes(item))), query);
    // A new name never pushes an old one out: it is refused once there is no room.
    if (others.length === data.break_even_scenarios.length && new Set(others.map((item) => nameKey(item.name))).size >= KEPT_SCENARIOS) {
      refuse(409, `You can keep ${KEPT_SCENARIOS} versions. Delete one to add another.`);
    }
    data.break_even_scenarios = [...others, saved];
    return saved;
  }],
  ["GET", "break-even", (data) => newestPerName(data.break_even_scenarios, "name")],
  ["GET", "break-even/latest", (data) => latest(data.break_even_scenarios)],
  ["DELETE", "break-even/:id", (data, { id }) => removeNamed(data, "break_even_scenarios", id, "name", "Scenario not found")],

  ["POST", "permits", (data, { body }) => {
    const fields = PERMIT(body);
    if (data.permits.length >= MAX_SAVED_ITEMS) refuse(409, `You can keep ${MAX_SAVED_ITEMS} permits. Remove one to add another.`);
    const saved = record(fields);
    data.permits.push(saved);
    return saved;
  }],
  ["GET", "permits", (data) => newestFirst(data.permits)],
  ["PATCH", "permits/:id", (data, { body, query, id }) => {
    const sent = { ...(body || {}), ...(query.get("status") && { status: query.get("status") }) };
    const changes = {};
    for (const [key, check] of Object.entries(PERMIT_CHANGES)) {
      if (sent[key] === null && key === "due_date") changes[key] = null;
      else if (sent[key] !== undefined && sent[key] !== null) changes[key] = check(sent[key], key);
    }
    const permit = data.permits.find((item) => item.id === id) || refuse(404, "Permit not found");
    return Object.assign(permit, changes, { updated_at: stamp() });
  }],
  ["DELETE", "permits/:id", (data, { id }) => remove(data, "permits", id, "Permit not found")],

  ["POST", "scaled-batches", (data, { body, query }) => {
    const saved = record(BATCH(body));
    const equipment = saved.recipe_name === EQUIPMENT_BUILD;
    if (equipment) refuseIfChanged(latest(data.scaled_batches.filter((item) => item.recipe_name === EQUIPMENT_BUILD)), query);
    data.scaled_batches = keepNewest([...data.scaled_batches, saved], equipment ? KEPT_VERSIONS : KEPT_BATCHES,
      (item) => (item.recipe_name === EQUIPMENT_BUILD) === equipment);
    return saved;
  }],
  ["GET", "scaled-batches", (data) => newestFirst(data.scaled_batches)],
  ["GET", "scaled-batches/latest", (data) => latest(data.scaled_batches)],
  ["DELETE", "scaled-batches/:id", (data, { id }) => remove(data, "scaled_batches", id, "Saved batch not found")],

  ["POST", "payroll-plans", (data, { body, query }) => {
    const saved = record(payrollRecord(PAYROLL(body)));
    const others = data.payroll_plans.filter((item) => nameKey(item.location) !== nameKey(saved.location));
    refuseIfChanged(latest(data.payroll_plans.filter((item) => !others.includes(item))), query);
    if (others.length === data.payroll_plans.length && others.length >= MAX_SAVED_ITEMS) {
      refuse(409, `You can keep ${MAX_SAVED_ITEMS} payroll plans. Delete one to add another.`);
    }
    data.payroll_plans = [...others, saved];
    return saved;
  }],
  ["GET", "payroll-plans", (data) => newestPerName(data.payroll_plans, "location")],
  ["GET", "payroll-plans/latest", (data) => latest(data.payroll_plans)],
  ["DELETE", "payroll-plans/:id", (data, { id }) => removeNamed(data, "payroll_plans", id, "location", "Payroll plan not found")],

  ["POST", "training-progress", (data, { body }) => {
    const fields = TRAINING(body);
    const saved = record({ ...fields, completed_at: fields.completed ? stamp() : null });
    data.training_progress = [...data.training_progress.filter((item) => item.module_id !== saved.module_id), saved];
    return saved;
  }],
  ["GET", "training-progress", (data) => newestFirst(data.training_progress)],

  ["GET", "launch-checklist", (data) => data.launch_checklists[0] ?? { done: [], launch_date: null }],
  ["PUT", "launch-checklist", (data, { body }) => {
    const saved = CHECKLIST(body);
    data.launch_checklists = [saved];
    return saved;
  }],
  ["PATCH", "launch-checklist", (data, { body }) => {
    const { check, uncheck, launch_date } = CHECKLIST_CHANGE(body);
    const now = data.launch_checklists[0] ?? { done: [], launch_date: null };
    const saved = CHECKLIST({
      done: [...new Set([...now.done, ...check])].filter((step) => !uncheck.includes(step)),
      launch_date: body.launch_date === undefined ? now.launch_date : launch_date,
    });
    data.launch_checklists = [saved];
    return saved;
  }],

  ["POST", "simulation-progress", (data, { body }) => {
    const saved = record(PRACTICE(body));
    data.simulation_progress = [...data.simulation_progress.filter((item) => item.scenario_id !== saved.scenario_id), saved];
    return saved;
  }],
  ["GET", "simulation-progress", (data) => data.simulation_progress],
  ["DELETE", "simulation-progress", (data) => { data.simulation_progress = []; return { deleted: true }; }],

  ["GET", "wallet", (data) => walletView(data.wallet || openWallet())],
  ["POST", "wallet/upgrades", (data, { body }) => buy(data, shape({ upgrade_id: text({ max: 40 }) })(body).upgrade_id)],

  ["GET", "summary", (data) => summarize(data)],
];

// Which addresses this device can answer. Everything else needs an account.
export const DEVICE_PATHS = new RegExp(`^/api/(${[...new Set(ROUTES.map(([, path]) => path.split("/")[0]))].join("|")})(/|$)`);

// ---------------- restoring a copy ----------------

// Each record from a file is checked like a new save, keeping its id and date.
const RESTORE = {
  truck_designs: DESIGN, kitchen_layouts: KITCHEN, recipes: RECIPE, scaled_batches: BATCH, customer_profiles: CUSTOMER,
  dishes: DISH, break_even_scenarios: BREAK_EVEN, permits: PERMIT, launch_checklists: CHECKLIST,
  training_progress: TRAINING, simulation_progress: PRACTICE,
  payroll_plans: (item) => payrollRecord(PAYROLL({ location: item.location, crew_schedule: item.crew_schedule })),
};

const ONE_PER = {
  recipes: "name", break_even_scenarios: "name", payroll_plans: "location",
  training_progress: "module_id", simulation_progress: "scenario_id",
};

export const readBackup = (contents) => {
  const notOurs = () => refuse(422, "That file is not a Foodtruck Apollo copy, so nothing was changed.");
  let file;
  try { file = JSON.parse(contents); } catch { notOurs(); }
  // A copy made on a device, or the backup downloaded from an account.
  const source = file?.app === BACKUP_APP ? file.data : file?.account && file.exported_at ? file : notOurs();
  if (!isObject(source)) notOurs();
  const data = empty();
  let skipped = 0;
  for (const [collection, check] of Object.entries(RESTORE)) {
    for (const item of Array.isArray(source[collection]) ? source[collection] : []) {
      try {
        if (item.truck_id) { skipped += 1; continue; } // Only one truck is kept on a device.
        const checked = check(item);
        data[collection].push(collection === "launch_checklists" ? checked : {
          ...checked,
          id: typeof item.id === "string" ? item.id : newId(),
          created_at: typeof item.created_at === "string" ? item.created_at : stamp(),
          ...(collection === "training_progress" && { completed_at: item.completed_at ?? null }),
        });
      } catch {
        skipped += 1;
      }
    }
    data[collection].sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
    // An account backup can hold older versions of the same thing: keep the newest of each.
    const field = ONE_PER[collection];
    if (field) data[collection] = [...new Map(data[collection].map((item) => [nameKey(item[field]), item])).values()];
  }
  const wallet = source.wallet || source.wallets?.[0];
  if (isObject(wallet?.owned)) {
    const restored = { wallet: openWallet() };
    for (const id of Object.keys(wallet.owned)) {
      try { buy(restored, id); } catch { skipped += 1; }
    }
    if (Object.keys(restored.wallet.owned).length) data.wallet = restored.wallet;
  }
  return { data, skipped };
};

export const hasWork = (data) => Boolean(
  Object.keys(data.wallet?.owned || {}).length
  || LISTS.some((name) => (name === "launch_checklists"
    ? data[name].some((list_) => list_.done.length || list_.launch_date)
    : data[name].length)),
);

/** What to ask before a copy is put on this device, or null when there is nothing to ask. replacing: there is work here now. */
export const restoreQuestion = (contents, replacing) => {
  const { data, skipped } = readBackup(contents);
  if (!hasWork(data) || (!replacing && !skipped)) return null; // restore() says why an empty copy is refused
  const text = [
    replacing && "It replaces the work that is on this device now.",
    skipped && `Items in the copy that cannot be read: ${skipped}. They will be left out.`,
  ].filter(Boolean).join(" ");
  return { title: "Restore the copy?", text, yes: "Restore it" };
};

// ---------------- the store ----------------

export const createDeviceStore = (getStorage = () => globalThis.localStorage) => {
  const raw = () => {
    try {
      return getStorage().getItem(DEVICE_KEY);
    } catch {
      return refuse(0, STORE_BLOCKED);
    }
  };
  const read = () => {
    const stored = raw();
    if (stored === null || stored === undefined) return empty();
    let data;
    try { data = JSON.parse(stored); } catch { refuse(0, STORE_DAMAGED); }
    if (!isObject(data) || LISTS.some((name) => data[name] !== undefined && !Array.isArray(data[name]))) refuse(0, STORE_DAMAGED);
    return { ...empty(), ...data };
  };
  const write = (data) => {
    try {
      getStorage().setItem(DEVICE_KEY, JSON.stringify(data));
    } catch (error) {
      refuse(0, /quota/i.test(`${error?.name} ${error?.message}`) ? STORE_FULL : STORE_BLOCKED);
    }
  };

  return {
    read,
    raw,
    write,
    hasWork: () => hasWork(read()),
    /** The same call the server takes: method, "/api/...?query", and the body as an object. */
    request(method, url, body) {
      const { pathname, searchParams } = new URL(url, "http://device");
      const parts = pathname.replace(/^\/api\//, "").split("/");
      let id;
      const route = ROUTES.find(([verb, path]) => {
        const wanted = path.split("/");
        return verb === method && wanted.length === parts.length
          && wanted.every((part, i) => part === parts[i] || (part === ":id" && parts[i] !== "latest"));
      });
      if (!route) refuse(404, "Not Found");
      if (route[1].endsWith("/:id")) id = decodeURIComponent(parts.at(-1));
      // Several trucks come with Pro, which needs an account. Never write one truck's work over another's.
      if (searchParams.get("truck_id")) refuse(401, SIGN_IN_NEEDED);
      let sent;
      if (body !== undefined) {
        const json = JSON.stringify(body);
        const most = route[1] === "truck-designs" ? MAX_UPLOAD_BYTES : MAX_BODY_BYTES;
        if (new TextEncoder().encode(json).length > most) refuse(413, "That is too large to save");
        sent = JSON.parse(json);
      }
      const data = read();
      const result = route[2](data, { body: sent, query: searchParams, id });
      if (method !== "GET") write(data);
      return result === undefined ? null : structuredClone(result);
    },
    erase() {
      try {
        getStorage().removeItem(DEVICE_KEY);
      } catch {
        refuse(0, STORE_BLOCKED);
      }
    },
    /** Take records out after they have moved into an account. */
    drop(collection, matches = () => true) {
      const data = read();
      if (collection === "wallet") data.wallet = null;
      else data[collection] = data[collection].filter((item) => !matches(item));
      if (hasWork(data)) write(data);
      else this.erase();
    },
    backup() {
      return { app: BACKUP_APP, kind: "device-copy", version: 1, exported_at: stamp(), data: read() };
    },
    /** Replaces what is on this device with a copy. A file that cannot be read changes nothing. */
    restore(contents) {
      const { data, skipped } = readBackup(contents);
      if (!hasWork(data)) refuse(422, "That copy has no saved work in it, so nothing was changed.");
      write(data);
      return { skipped };
    },
  };
};

export const deviceStore = createDeviceStore();
