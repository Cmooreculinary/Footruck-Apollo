import test from "node:test";
import assert from "node:assert/strict";
import { ApiClient } from "./api.js";
import { createDeviceStore } from "./deviceStore.mjs";
import { moveDeviceWork, moveWork, planMove, savedWhen } from "./moveWork.mjs";
import { memoryStorage } from "./testStorage.mjs";

// The device store answers like the server, so a second one stands in for the account.
const side = () => {
  const storage = memoryStorage();
  const store = createDeviceStore(() => storage);
  const api = new ApiClient({ device: store });
  api.setSession("device");
  return { api, store };
};

const DESIGN = { primary_color: "#fff", accent_color: "#000", finish_type: "CATALOG", business_name: "Ana's" };
const RECIPE = { name: "Birria", prep_time: 10, cook_time: 20, batch_yield: 30, cost_per_serving: 2.5, ingredients: [{ name: "Beef" }], steps: [] };
const BREAK_EVEN = {
  name: "Plan", fixed_expenses: 1, avg_menu_price: 10, avg_cost_per_plate: 4, operating_days: 20,
  avg_customers_per_day: 1, projected_sales: 20, net_profit: 119,
};
const BATCH = { recipe_name: "Birria", target_servings: 60, total_batch_cost: 9, cost_per_unit: 1, prep_time_hours: 1, ingredients: [] };

const fill = async ({ api }) => {
  await api.buyUpgrade("awning");
  await api.buyUpgrade("logo");
  await api.saveTruckDesign({ ...DESIGN, awning: "classic" });
  await api.saveKitchenLayout({ truck_model: "van", equipment: [], estimated_cost: 5 });
  await api.saveScaledBatch({ ...BATCH, recipe_name: "Equipment Build", ingredients: [{ id: "a" }] });
  await api.saveScaledBatch(BATCH);
  await api.saveRecipe(RECIPE);
  await api.saveCustomerProfile({ archetypes: ["family"], age_range: [20, 40], income_level: 3 });
  await api.saveDish({ name: "Taco", narrative: "n", primary_component: "p", x_factor: "x", flavor_profiles: [] });
  await api.saveBreakEvenScenario(BREAK_EVEN);
  await api.saveBreakEvenScenario({ ...BREAK_EVEN, name: "Second" });
  await api.savePayrollPlan({ location: "Truck", crew_schedule: [] });
  await api.savePermit({ name: "Hood", category: "fire" });
  await api.saveLaunchChecklist({ done: ["costs"], launch_date: null });
  await api.saveTrainingProgress({ module_id: 1, module_title: "Clean", completed: true });
  await api.saveSimulationProgress({ scenario_id: 1, selected_answer: "a", is_correct: true, progress_percent: 50 });
};

test("a new account gets everything, and the device is left empty", async () => {
  const device = side();
  const account = side();
  await fill(device);
  const result = await moveDeviceWork(account.api, device.store, { newAccount: true });
  assert.deepEqual(result.failed, []);
  assert.deepEqual(result.waiting, []);
  assert.equal(device.store.hasWork(), false);
  assert.equal(device.store.read().wallet, null);
  const summary = await account.api.getSummary();
  assert.ok(Object.values(summary).every((value) => value !== null), JSON.stringify(summary));
  assert.equal((await account.api.getLatestBreakEven()).name, "Second", "The newest stays newest.");
  assert.equal((await account.api.getScaledBatches()).length, 2);
  const wallet = await account.api.getWallet();
  assert.equal(wallet.balance, 5500, "Every upgrade bought on the device, used or not.");
});

test("one refused item stays on the device and the rest still moves", async () => {
  const device = side();
  const account = side();
  await fill(device);
  account.api.saveRecipe = async () => { throw Object.assign(new Error("You can keep 100 recipes."), { status: 409 }); };
  account.api.buyUpgrade = async () => { throw Object.assign(new Error("Not now"), { status: 500 }); };
  account.api.saveTruckDesign = async () => { throw Object.assign(new Error("Buy first"), { status: 403 }); };
  const result = await moveDeviceWork(account.api, device.store, { newAccount: true });
  assert.deepEqual(result.failed.map((item) => item.label), ["Truck upgrades", "Truck design", "Recipe: Birria"]);
  const left = device.store.read();
  assert.equal(left.recipes.length, 1);
  assert.equal(left.truck_designs.length, 1);
  assert.equal(Object.keys(left.wallet.owned).length, 2);
  assert.equal(left.permits.length, 0);
  assert.equal((await account.api.getPermits()).length, 1);
});

test("a lost connection stops the move and keeps what did not get there", async () => {
  const device = side();
  const account = side();
  await fill(device);
  account.api.saveRecipe = async () => { throw new Error("The server could not be reached."); };
  const result = await moveDeviceWork(account.api, device.store, { newAccount: true });
  assert.equal(result.failed.length, 1);
  assert.equal(device.store.read().recipes.length, 1);
  assert.equal(device.store.read().permits.length, 1);
  assert.equal((await account.api.getPermits()).length, 0);

  account.api.getRecipes = async () => { throw new Error("offline"); };
  await assert.rejects(moveDeviceWork(account.api, device.store), /offline/);
  assert.equal(device.store.read().recipes.length, 1);
});

test("an account with the same kind of thing is asked about, item by item", async () => {
  const device = side();
  const account = side();
  await device.api.saveRecipe({ ...RECIPE, cost_per_serving: 3 });
  await device.api.saveRecipe({ ...RECIPE, name: "Slaw" });
  await device.api.saveBreakEvenScenario({ ...BREAK_EVEN, fixed_expenses: 900 });
  await device.api.savePermit({ name: "Hood", category: "fire", status: "complete" });
  await device.api.savePermit({ name: "Water", category: "city" });
  await device.api.saveLaunchChecklist({ done: ["costs"], launch_date: null });
  await account.api.saveRecipe(RECIPE);
  await account.api.saveBreakEvenScenario(BREAK_EVEN);
  await account.api.savePermit({ name: "hood", category: "fire" });
  await account.api.savePermit({ name: "Water", category: "city" });
  await account.api.saveLaunchChecklist({ done: ["spot"], launch_date: null });

  const plan = await planMove(account.api, device.store.read());
  assert.deepEqual(plan.map((item) => [item.label, item.action]), [
    ["Recipe: Birria", "choose"], ["Recipe: Slaw", "add"], ["Break-even: Plan", "choose"],
    ["Permit: Hood", "choose"], ["Permit: Water", "same"], ["Launch checklist", "choose"],
  ]);

  // Before anything is chosen, only what needs no choice moves.
  const first = await moveDeviceWork(account.api, device.store);
  assert.equal(first.waiting.length, 4);
  assert.equal(device.store.read().recipes.length, 1);
  assert.equal((await account.api.getRecipes()).length, 2);

  const again = await planMove(account.api, device.store.read());
  const choices = Object.fromEntries(again.map((item) => [item.id, item.kind === "breakEven" ? "account" : "device"]));
  const done = await moveWork(account.api, device.store, again, { choices });
  assert.deepEqual(done.failed, []);
  assert.equal(device.store.hasWork(), false);
  assert.equal((await account.api.getRecipes()).find((item) => item.name === "Birria").cost_per_serving, 3);
  assert.equal((await account.api.getLatestBreakEven()).fixed_expenses, 1);
  assert.deepEqual((await account.api.getPermits()).map((item) => item.status).sort(), ["complete", "pending"]);
  assert.deepEqual((await account.api.getLaunchChecklist()).done, ["costs"]);
});

test("an existing account spends its own capital only for the design that is kept", async () => {
  const device = side();
  const account = side();
  await device.api.buyUpgrade("awning");
  await device.api.buyUpgrade("logo");
  await device.api.saveTruckDesign({ ...DESIGN, awning: "classic" });
  await account.api.saveTruckDesign({ ...DESIGN, business_name: "Theirs" });
  const plan = await planMove(account.api, device.store.read());
  const keepAccount = await moveWork(account.api, device.store, plan, { choices: { [plan[0].id]: "account" } });
  assert.deepEqual(keepAccount.failed, []);
  assert.equal((await account.api.getWallet()).balance, 10000);
  assert.equal(device.store.hasWork(), false);

  await device.api.buyUpgrade("awning");
  await device.api.saveTruckDesign({ ...DESIGN, awning: "classic" });
  const next = await planMove(account.api, device.store.read());
  await moveWork(account.api, device.store, next, { choices: { [next[0].id]: "device" } });
  assert.equal((await account.api.getWallet()).balance, 7500);
  assert.equal((await account.api.getLatestTruckDesign()).awning, "classic");
});

test("a move never pushes something out of a full account, or spends capital for nothing", async () => {
  const device = side();
  const account = side();
  for (let i = 0; i < 19; i += 1) await account.api.saveBreakEvenScenario({ ...BREAK_EVEN, name: `A${i}` });
  await device.api.saveBreakEvenScenario({ ...BREAK_EVEN, name: "One" });
  await device.api.saveBreakEvenScenario({ ...BREAK_EVEN, name: "Two" });
  await account.api.buyUpgrade("wrap");
  await account.api.buyUpgrade("sign");
  await device.api.buyUpgrade("awning");
  await device.api.saveTruckDesign({ ...DESIGN, awning: "classic" });
  const result = await moveDeviceWork(account.api, device.store);
  assert.deepEqual(result.failed.map((item) => item.label), ["Truck design", "Break-even: Two"]);
  assert.equal((await account.api.getBreakEvenScenarios()).length, 20);
  assert.equal((await account.api.getWallet()).balance, 500);
  assert.equal(device.store.read().break_even_scenarios.length, 1);
  assert.equal(device.store.read().truck_designs.length, 1);
});

test("what to keep is told in the words and prices people see, with a date", async () => {
  const [device, account] = [side(), side()];
  const profile = { archetypes: ["corporate", "families"], age_range: [20, 40], income_level: 1 };
  await device.api.saveCustomerProfile(profile);
  await account.api.saveCustomerProfile({ ...profile, archetypes: ["event"] });
  await device.api.saveTruckDesign({ ...DESIGN, business_name: "", base_model: "truck_01", paint_id: 2 });
  await account.api.saveTruckDesign({ ...DESIGN, base_model: "truck_02", paint_id: 4 });
  await device.api.saveRecipe(RECIPE);
  await device.api.savePermit({ name: "Fire", category: "fire", status: "in_progress", due_date: "2027-03-01" });
  const plan = await planMove(account.api, device.store.read());
  const find = (kind) => plan.find((item) => item.kind === kind);
  assert.equal(find("customers").detail, "Office workers, Families");
  assert.equal(find("customers").theirDetail, "Event crowds");
  assert.match(find("design").detail, /^No name yet, Classic Step Van, /);
  assert.match(find("design").theirDetail, /^"Ana's", Modern Step Van, /);
  assert.match(find("customers").when, /^, saved \w{3} \d+ at \d+:\d\d [AP]M$/);
  assert.match(find("recipe").detail, /\$2\.50 a serving/);
  assert.match(find("permit").detail, /^Applied or booked, due /);
  assert.equal(savedWhen({}), "");
});
