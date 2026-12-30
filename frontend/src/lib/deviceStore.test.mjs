import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { STARTING_CAPITAL, TRUCK_UPGRADES } from "../config/upgrades.js";
import { ApiClient, SESSION_ENDED, SIGNED_OUT } from "./api.js";
import { createDeviceStore, DEVICE_KEY, STORE_BLOCKED, STORE_DAMAGED, STORE_FULL, restoreQuestion } from "./deviceStore.mjs";
import { memoryStorage } from "./testStorage.mjs";

const signedOut = () => {
  const storage = memoryStorage();
  const api = new ApiClient({ device: createDeviceStore(() => storage) });
  api.setSession("device");
  return { api, storage };
};
const status = (code, words) => (error) => error.status === code && (!words || words.test(error.message));

const DESIGN = { primary_color: "#fff", accent_color: "#000", finish_type: "CATALOG", business_name: "Ana's", base_model: "van", paint_id: 4 };
const RECIPE = { name: "Birria", prep_time: 10, cook_time: 20, batch_yield: 30, cost_per_serving: 2.5, ingredients: [{ name: "Beef" }], steps: [{ id: 1 }] };
const BREAK_EVEN = {
  name: "Plan", fixed_expenses: 1, avg_menu_price: 10, avg_cost_per_plate: 4, operating_days: 20,
  avg_customers_per_day: 1, break_even_units: 1, projected_sales: 20, net_profit: 119,
};
const crew = (name) => ({ name, hourly_rate_cents: 1500, daily_minutes: [60, 0, 0, 0, 0, 0, 0] });

test("practice money and upgrade prices match the server's", () => {
  const server = readFileSync(new URL("../../../backend/server.py", import.meta.url), "utf8");
  const block = server.match(/TRUCK_UPGRADES = \{\n([\s\S]*?)\n\}/)[1];
  const theirs = [...block.matchAll(/"(\w+)": \{"name": "([^"]+)", "cost": ([\d_]+)/g)]
    .map(([, id, name, cost]) => ({ id, name, cost: Number(cost.replaceAll("_", "")) }));
  assert.deepEqual(TRUCK_UPGRADES.map(({ id, name, cost }) => ({ id, name, cost })), theirs);
  assert.equal(STARTING_CAPITAL, Number(server.match(/^STARTING_CAPITAL = ([\d_]+)/m)[1].replaceAll("_", "")));
});

test("a signed-out screen may ask at once: the call waits for the session check", async () => {
  const storage = memoryStorage();
  const api = new ApiClient({ device: createDeviceStore(() => storage) });
  let answered = false;
  const asked = api.getRecipes().then((value) => { answered = true; return value; });
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(answered, false);
  api.setSession("device");
  assert.deepEqual(await asked, []);
});

test("what only an account has is refused without calling the server", async () => {
  const { api } = signedOut();
  for (const call of [
    () => api.getPanel(), () => api.listTrainingDocuments(), () => api.getTrucks(), () => api.getLatestStartupBudget(),
    () => api.getBusinessPlan(), () => api.exportAccount(), () => api.saveTruckDesign(DESIGN, "truck-2"),
  ]) await assert.rejects(call(), status(401, /Sign in/));
});

test("a truck design is one per device and needs its upgrades bought", async () => {
  const { api } = signedOut();
  assert.equal(await api.getLatestTruckDesign(), null);
  await assert.rejects(api.saveTruckDesign({ ...DESIGN, awning: "classic", wrap_id: "flames" }), status(403, /Awning, Pattern wrap/));
  let wallet = await api.getWallet();
  assert.equal(wallet.balance, 10000);
  wallet = await api.buyUpgrade("awning");
  wallet = await api.buyUpgrade("awning");
  assert.equal(wallet.balance, 7500);
  assert.equal(wallet.upgrades.find((item) => item.id === "awning").owned, true);
  await api.buyUpgrade("wrap");
  await assert.rejects(api.buyUpgrade("sign"), status(409, /2,000 more/));
  await api.saveTruckDesign({ ...DESIGN, awning: "classic" });
  await api.saveTruckDesign({ ...DESIGN, business_name: "Second" });
  assert.equal((await api.getLatestTruckDesign()).business_name, "Second");
  await assert.rejects(api.saveTruckDesign({ ...DESIGN, paint_id: 31 }), status(422, /at most 30/));
  await assert.rejects(api.saveTruckDesign({ ...DESIGN, logo_url: "x".repeat(4_000_001) }), status(413));
});

test("recipes update by id and refuse a used name unless told to replace", async () => {
  const { api } = signedOut();
  const first = await api.saveRecipe(RECIPE);
  assert.equal(first.waste_percent, 5);
  await assert.rejects(api.saveRecipe({ ...RECIPE, name: " birria " }), status(409, /already have a recipe/));
  await api.saveRecipe({ ...RECIPE, name: "Slaw" });
  const renamed = await api.saveRecipe({ ...first, name: "Birria Tacos" });
  assert.equal(renamed.id, first.id);
  assert.deepEqual((await api.getRecipes()).map((item) => item.name), ["Birria Tacos", "Slaw"]);
  await assert.rejects(api.saveRecipe({ ...first, name: "slaw" }), status(409));
  await api.saveRecipe({ ...first, name: "slaw" }, { replace: true });
  assert.deepEqual((await api.getRecipes()).map((item) => item.id), [first.id]);
  assert.equal((await api.saveRecipe({ ...RECIPE, id: "gone", name: "New" })).name, "New");
  await assert.rejects(api.saveRecipe({ ...RECIPE, name: "x", batch_yield: 0 }), status(422, /Servings must be at least 1/));
  await api.deleteRecipe(first.id);
  await assert.rejects(api.deleteRecipe(first.id), status(404));
});

test("break-even keeps one per name, at most twenty, with optional fixed-cost lines", async () => {
  const { api } = signedOut();
  const lines = [{ label: "Rent", amount: 900 }, { label: "Gas", amount: null }];
  await api.saveBreakEvenScenario({ ...BREAK_EVEN, fixed_costs: lines });
  assert.deepEqual((await api.getLatestBreakEven()).fixed_costs, lines);
  await api.saveBreakEvenScenario({ ...BREAK_EVEN, name: " plan ", fixed_expenses: 7 });
  assert.deepEqual((await api.getBreakEvenScenarios()).map((item) => item.fixed_expenses), [7]);
  for (let number = 1; number < 20; number += 1) await api.saveBreakEvenScenario({ ...BREAK_EVEN, name: `S${number}` });
  await assert.rejects(api.saveBreakEvenScenario({ ...BREAK_EVEN, name: "S20" }), status(409, /^You can keep 20 versions\. Delete one to add another\.$/));
  const listed = await api.getBreakEvenScenarios();
  assert.deepEqual([listed.length, listed[0].name, listed.at(-1).name], [20, "S19", " plan "], "nothing was deleted");
  await api.saveBreakEvenScenario({ ...BREAK_EVEN, name: "PLAN", fixed_expenses: 9 }); // replacing still works
  assert.equal((await api.getBreakEvenScenarios()).length, 20);
  await api.deleteBreakEvenScenario((await api.getLatestBreakEven()).id);
  assert.equal((await api.getLatestBreakEven()).name, "S19");
  await api.saveBreakEvenScenario({ ...BREAK_EVEN, name: "S20" });
});

test("payroll, permits, batches, checklist, training and practice behave like the server", async () => {
  const { api } = signedOut();
  const plan = await api.savePayrollPlan({ location: " Truck 1 ", crew_schedule: [crew("Ana")] });
  assert.deepEqual([plan.location, plan.schema_version, plan.weekly_minutes, plan.base_wages_cents], ["Truck 1", 2, 60, 1500]);
  await api.savePayrollPlan({ location: "Truck 2", crew_schedule: [crew("Ben")] });
  await api.savePayrollPlan({ location: "truck 1", crew_schedule: [crew("Cy")] });
  const plans = await api.getPayrollPlans();
  assert.deepEqual(plans.map((item) => item.crew_schedule[0].name), ["Cy", "Ben"]);
  await api.deletePayrollPlan(plans[0].id);
  assert.equal((await api.getPayrollPlans()).length, 1);
  await assert.rejects(api.savePayrollPlan({ location: "x", crew_schedule: [{ ...crew("A"), extra: 1 }] }), status(422));

  const permit = await api.savePermit({ name: "Hood", category: "fire", due_date: "2027-01-05" });
  assert.equal(permit.status, "pending");
  const edited = await api.updatePermit(permit.id, { name: "Hood check", notes: "Call Sam" });
  assert.deepEqual([edited.name, edited.notes, edited.due_date], ["Hood check", "Call Sam", "2027-01-05"]);
  assert.equal((await api.updatePermit(permit.id, { due_date: null })).due_date, null);
  assert.equal((await api.updatePermitStatus(permit.id, "complete")).status, "complete");
  await assert.rejects(api.updatePermit(permit.id, { status: "lost" }), status(422));
  await assert.rejects(api.updatePermit(permit.id, { name: "  " }), status(422));
  await api.deletePermit(permit.id);
  await assert.rejects(api.deletePermit(permit.id), status(404));

  const batch = { recipe_name: "Tacos", target_servings: 1, total_batch_cost: 1, cost_per_unit: 1, prep_time_hours: 1, ingredients: [] };
  await api.saveScaledBatch({ ...batch, recipe_name: "Equipment Build" });
  for (let i = 0; i < 23; i += 1) await api.saveScaledBatch({ ...batch, target_servings: i });
  const batches = await api.getScaledBatches();
  assert.equal(batches.filter((item) => item.recipe_name === "Tacos").length, 20);
  assert.equal(batches.length, 21);
  await api.deleteScaledBatch(batches[0].id);
  assert.equal((await api.getScaledBatches()).length, 20);

  assert.deepEqual(await api.getLaunchChecklist(), { done: [], launch_date: null });
  await api.saveLaunchChecklist({ done: ["costs"], launch_date: "2027-04-01" });
  assert.deepEqual(await api.getLaunchChecklist(), { done: ["costs"], launch_date: "2027-04-01" });
  await assert.rejects(api.saveLaunchChecklist({ done: [], launch_date: "2027-02-30" }), status(422));

  for (const completed of [true, false, true]) await api.saveTrainingProgress({ module_id: 2, module_title: "Clean", completed });
  assert.deepEqual((await api.getTrainingProgress()).map((item) => item.completed), [true]);

  await api.saveSimulationProgress({ scenario_id: 1, selected_answer: "a", is_correct: true, progress_percent: 50 });
  await api.saveSimulationProgress({ scenario_id: 1, selected_answer: "b", is_correct: false, progress_percent: 50 });
  assert.deepEqual((await api.getSimulationProgress()).map((item) => item.selected_answer), ["b"]);
  await api.clearSimulationProgress();
  assert.deepEqual(await api.getSimulationProgress(), []);
});

test("a kitchen keeps its inside size, and pieces under the truck or set aside", async () => {
  const { api } = signedOut();
  const piece = (place) => ({ id: `tank-${place}`, equipmentId: "water_tank_fresh", x: 0, y: 0, rotation: 0, place });
  const layout = { truck_model: "truck_01", interior: { width: 168, depth: 84 }, equipment: [piece("outside"), piece("aside"), piece(null)] };
  await api.saveKitchenLayout(layout);
  const saved = await api.getLatestKitchenLayout();
  assert.deepEqual([saved.interior, saved.equipment], [layout.interior, layout.equipment]);
  await assert.rejects(api.saveKitchenLayout({ ...layout, equipment: [piece("roof")] }), status(422));
});

test("break-even keeps what a plate costs", async () => {
  const { api } = signedOut();
  const costs = { food: 3.6, packaging: 0.4, card_fee_percent: 2.9 };
  await api.saveBreakEvenScenario({ ...BREAK_EVEN, plate_costs: costs });
  assert.deepEqual((await api.getLatestBreakEven()).plate_costs, costs);
  await assert.rejects(api.saveBreakEvenScenario({ ...BREAK_EVEN, plate_costs: { food: -1 } }), status(422));
});

test("the summary has the server's shape, with null for what is missing", async () => {
  const { api } = signedOut();
  const empty = await api.getSummary();
  assert.equal(Object.keys(empty).length, 12);
  assert.ok(Object.values(empty).every((value) => value === null));
  await api.saveRecipe(RECIPE);
  await api.saveCustomerProfile({ archetypes: ["family"], age_range: [20, 40], income_level: 3 });
  await api.saveDish({ narrative: "", primary_component: "", x_factor: "", flavor_profiles: [] });
  await api.saveKitchenLayout({ truck_model: "van", equipment: [{ id: "a", equipmentId: "g", x: 0, y: 0 }], estimated_cost: 900 });
  await api.saveLaunchChecklist({ done: ["costs"], launch_date: "2027-04-01" });
  const summary = await api.getSummary();
  assert.deepEqual(summary.checklist, { done: ["costs"], launch_date: "2027-04-01" });
  assert.deepEqual(summary.recipes, { count: 1, name: "Birria", cost_per_serving: 2.5 });
  assert.deepEqual(summary.customers, { groups: ["family"] });
  assert.deepEqual(summary.dish, { name: "" });
  assert.deepEqual(summary.kitchen, { pieces: 1, cost: 900 });
});

test("a full, blocked or damaged browser store says so and loses nothing", async () => {
  const { api, storage } = signedOut();
  await api.saveRecipe(RECIPE);
  const before = storage.getItem(DEVICE_KEY);
  const set = storage.setItem;
  storage.setItem = () => { throw Object.assign(new Error("exceeded"), { name: "QuotaExceededError" }); };
  await assert.rejects(api.saveRecipe({ ...RECIPE, name: "Two" }), { message: STORE_FULL });
  storage.setItem = () => { throw new Error("denied"); };
  await assert.rejects(api.saveRecipe({ ...RECIPE, name: "Two" }), { message: STORE_BLOCKED });
  storage.setItem = set;
  assert.equal(storage.getItem(DEVICE_KEY), before);

  storage.setItem(DEVICE_KEY, "{half");
  await assert.rejects(api.getRecipes(), { message: STORE_DAMAGED });
  await assert.rejects(api.saveRecipe(RECIPE), { message: STORE_DAMAGED });
  assert.equal(storage.getItem(DEVICE_KEY), "{half");

  const blocked = new ApiClient({ device: createDeviceStore(() => { throw new Error("SecurityError"); }) });
  blocked.setSession("device");
  await assert.rejects(blocked.getRecipes(), { message: STORE_BLOCKED });
});

test("a copy restores the work, and a wrong file changes nothing", async () => {
  const storage = memoryStorage();
  const store = createDeviceStore(() => storage);
  store.request("POST", "/api/recipes", RECIPE);
  store.request("POST", "/api/wallet/upgrades", { upgrade_id: "logo" });
  store.request("POST", "/api/payroll-plans", { location: "Truck", crew_schedule: [crew("Ana")] });
  const copy = JSON.stringify(store.backup());
  store.erase();
  assert.equal(store.hasWork(), false);
  assert.deepEqual(store.restore(copy), { skipped: 0 });
  assert.equal(store.read().recipes[0].name, "Birria");
  assert.equal(store.read().wallet.balance, 8000);
  assert.equal(store.read().payroll_plans[0].base_wages_cents, 1500);
  const before = storage.getItem(DEVICE_KEY);
  for (const bad of ["not json", "{}", "[1]", JSON.stringify({ app: "foodtruck-apollo", data: { recipes: [{ name: 3 }] } })]) {
    assert.throws(() => store.restore(bad), /nothing was changed/);
  }
  assert.equal(storage.getItem(DEVICE_KEY), before);

  // The backup downloaded from an account restores too. Other trucks stay in the account.
  const account = {
    account: { user_id: "u" }, exported_at: "2027-01-01", recipes: [{ ...RECIPE, id: "r1", user_id: "u" }],
    truck_designs: [{ ...DESIGN, truck_id: "t2" }], wallets: [{ owned: { sign: 3500 } }],
  };
  assert.deepEqual(store.restore(JSON.stringify(account)), { skipped: 1 });
  assert.equal(store.read().recipes[0].id, "r1");
  assert.equal(store.read().wallet.balance, 6500);
});

test("when a session ends by itself, the message says what happened to the work", async () => {
  const { api, storage } = signedOut();
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ detail: "Not authenticated" }), { status: 401 });
  try {
    let ended = 0;
    api.onSessionEnded = () => { ended += 1; api.setSession("device"); };
    api.setSession("account");
    await assert.rejects(api.saveRecipe(RECIPE), { message: SESSION_ENDED, status: 401, sessionEnded: true });
    assert.equal(ended, 1);
    assert.equal(storage.getItem(DEVICE_KEY), null, "Nothing is filed as saved.");
    api.setSession("account");
    await assert.rejects(api.getRecipes(), { message: SIGNED_OUT });
    // Signed in before and the server cannot answer: nothing is treated as signed out.
    api.setSession("unreachable");
    await assert.rejects(api.getRecipes(), { status: 401 });
    assert.equal(ended, 2);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("before a copy is put on the device, the question counts what cannot be read", () => {
  const copy = (recipes) => JSON.stringify({ app: "foodtruck-apollo", data: { recipes } });
  const good = copy([RECIPE]);
  const partly = copy([RECIPE, { ...RECIPE, name: "Bad", batch_yield: 0 }]);
  assert.equal(restoreQuestion(good, false), null);
  assert.equal(restoreQuestion(good, true).text, "It replaces the work that is on this device now.");
  assert.equal(restoreQuestion(partly, false).text, "Items in the copy that cannot be read: 1. They will be left out.");
  assert.match(restoreQuestion(partly, true).text, /^It replaces .* cannot be read: 1\./);
  assert.equal(restoreQuestion(copy([]), true), null); // restore() refuses it and says why
  assert.throws(() => restoreQuestion("hello", true), /not a Foodtruck Apollo copy/);
});
