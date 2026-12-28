import test from "node:test";
import assert from "node:assert/strict";
import { ApiClient } from "./api.js";
import { CHANGED_ELSEWHERE, createDeviceStore } from "./deviceStore.mjs";
import { createDrafts } from "./drafts.mjs";
import { memoryStorage } from "./testStorage.mjs";

// The same person has the app open twice. No save may silently undo another.
const tab = () => {
  const storage = memoryStorage();
  const api = new ApiClient({ device: createDeviceStore(() => storage) });
  api.setSession("device");
  return api;
};
const later = () => new Promise((resolve) => setTimeout(resolve, 5)); // saves are told apart by their time
const DESIGN = { primary_color: "#fff", accent_color: "#000", finish_type: "CATALOG", business_name: "Ana's" };
const RECIPE = { name: "Birria", prep_time: 1, cook_time: 1, batch_yield: 30, cost_per_serving: 2, ingredients: [], steps: [] };
const PLAN = {
  name: "Plan", fixed_expenses: 1, avg_menu_price: 10, avg_cost_per_plate: 4, operating_days: 20, avg_customers_per_day: 1,
  projected_sales: 20, net_profit: 119,
};
const CREW = [{ name: "Ana", hourly_rate_cents: 1500, daily_minutes: [60, 0, 0, 0, 0, 0, 0] }];
const LIST = { recipe_name: "Equipment Build", target_servings: 1, total_batch_cost: 1, cost_per_unit: 0, prep_time_hours: 0, ingredients: [] };

const SAVES = {
  design: [(api, how) => api.saveTruckDesign(DESIGN, null, how), (api) => api.getLatestTruckDesign()],
  kitchen: [(api, how) => api.saveKitchenLayout({ truck_model: "van", equipment: [] }, null, how), (api) => api.getLatestKitchenLayout()],
  customers: [(api, how) => api.saveCustomerProfile({ archetypes: [], age_range: [20, 30], income_level: 1 }, how), (api) => api.getLatestCustomerProfile()],
  dish: [(api, how) => api.saveDish({ narrative: "", primary_component: "", x_factor: "", flavor_profiles: [] }, how), (api) => api.getLatestDish()],
  "break-even": [(api, how) => api.saveBreakEvenScenario(PLAN, how), (api) => api.getLatestBreakEven()],
  payroll: [(api, how) => api.savePayrollPlan({ location: "Main truck", crew_schedule: CREW }, how), (api) => api.getLatestPayrollPlan()],
  equipment: [(api, how) => api.saveScaledBatch(LIST, how), (api) => api.getLatestScaledBatch()],
};
const changed = (error) => error.status === 412 && error.message === CHANGED_ELSEWHERE && Boolean(error.savedAt);

for (const [name, [save, load]] of Object.entries(SAVES)) {
  test(`${name}: a save from an older screen is refused, and nothing is lost`, async () => {
    const api = tab();
    await save(api, { base: "" }); // nothing was there
    const opened = (await load(api)).created_at;
    await later();
    await save(api, { base: opened });
    const newer = (await load(api)).created_at;
    await assert.rejects(save(api, { base: opened }), changed);
    await assert.rejects(save(api, { base: "" }), changed);
    assert.equal((await load(api)).created_at, newer);
    await save(api); // the person chose this one
    await later();
  });
}

test("a recipe is checked by its id, and a name nobody used by its name", async () => {
  const api = tab();
  const recipe = await api.saveRecipe(RECIPE);
  await later();
  await api.saveRecipe({ ...RECIPE, id: recipe.id, batch_yield: 60 }, { base: recipe.created_at });
  await assert.rejects(api.saveRecipe({ ...RECIPE, id: recipe.id }, { base: recipe.created_at }), changed);
  assert.equal((await api.getRecipes())[0].batch_yield, 60);
  await api.saveBreakEvenScenario(PLAN);
  await api.saveBreakEvenScenario({ ...PLAN, name: "Winter" }, { base: "" }); // another name does not stand in the way
});

test("ticks from two screens add up, and only what was tapped changes", async () => {
  const api = tab();
  await api.saveLaunchChecklist({ done: ["costs"], launch_date: "2027-04-10" });
  assert.deepEqual(await api.changeLaunchChecklist({ launch_date: "2027-05-01" }), { done: ["costs"], launch_date: "2027-05-01" });
  assert.deepEqual(await api.changeLaunchChecklist({ check: ["menu", "costs"] }), { done: ["costs", "menu"], launch_date: "2027-05-01" });
  assert.deepEqual(await api.changeLaunchChecklist({ uncheck: ["costs"] }), { done: ["menu"], launch_date: "2027-05-01" });
  assert.deepEqual(await api.changeLaunchChecklist({ launch_date: null }), { done: ["menu"], launch_date: null });
  await assert.rejects(api.changeLaunchChecklist({ launch_date: "2027-02-30" }), { status: 422 });
});

test("the server's answer to an older screen says when the other save was", async () => {
  const api = tab();
  api.setSession("account");
  const asked = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (url) => {
    asked.push(url);
    return { ok: false, status: 412, json: async () => ({ detail: { message: "Changed.", saved_at: "2026-12-27T10:00:00Z" } }) };
  };
  try {
    await assert.rejects(api.saveKitchenLayout({}, "t 1", { base: "2026-12-27T09:00:00.123456Z" }), { status: 412, message: "Changed.", savedAt: "2026-12-27T10:00:00Z" });
    await assert.rejects(api.saveKitchenLayout({}, null, { base: "" }));
    await assert.rejects(api.saveKitchenLayout({}));
  } finally {
    globalThis.fetch = real;
  }
  assert.deepEqual(asked, [
    "/api/kitchen-layouts?truck_id=t+1&base=2026-12-27T09%3A00%3A00.123456Z", "/api/kitchen-layouts?base=", "/api/kitchen-layouts",
  ]);
});

test("kept changes remember which save they were started from, until someone else owns them", () => {
  const storage = memoryStorage();
  const drafts = createDrafts(() => storage);
  drafts.write("device", "payroll:main truck", { a: 1 }, undefined, "2026-12-27T10:00:00Z");
  drafts.flush();
  assert.equal(drafts.base("device", "payroll:main truck"), "2026-12-27T10:00:00Z");
  drafts.move("device", "user_a"); // signing in: the account's saves have other times
  assert.deepEqual(drafts.read("user_a", "payroll:main truck"), { a: 1 });
  assert.equal(drafts.base("user_a", "payroll:main truck"), undefined);
});

test("which recipe was open is not an unsaved change", () => {
  const storage = memoryStorage();
  const drafts = createDrafts(() => storage);
  drafts.write("user_a", "recipe-open", "r1");
  drafts.write("user_a", "scaling", { servings: 60 });
  assert.deepEqual(drafts.unsaved("user_a"), []);
  drafts.write("user_a", "recipe:r1", { name: "x" });
  assert.deepEqual(drafts.unsaved("user_a"), ["recipe:r1"]);
});
