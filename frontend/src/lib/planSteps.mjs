// Turns the saved-work summary into the few words the home and section screens show.
// Any part of the summary may be missing, which means nothing is saved for it yet.
import { getPaintById } from "../config/paintCatalog.js";
import { daysUntil, launchProgress } from "./launchChecklist.mjs";
import { crewPayDiffers } from "./payrollPlan.mjs";

/** The names people see for the customer groups that are saved as short codes. */
export const GROUPS = { corporate: "Office workers", student: "Students", tourist: "Visitors", event: "Event crowds", families: "Families" };

const count = (value, one, many = `${one}s`) => `${value.toLocaleString("en-US")} ${value === 1 ? one : many}`;
const dollars = (value, cents = false) => value.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
const shortDate = (date) => new Date(`${date}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });

const groupWords = (groups = []) => {
  if (!groups.length) return "";
  const names = groups.map((group) => GROUPS[group]).filter(Boolean);
  if (names.length !== groups.length || names.length > 2) return count(groups.length, "customer group");
  return names.map((name, index) => (index ? name.toLowerCase() : name)).join(" and ");
};

const recipeWords = (recipes) => {
  if (!recipes?.count) return "";
  const name = recipes.name || count(recipes.count, "recipe");
  return recipes.cost_per_serving > 0 ? `${name}, ${dollars(recipes.cost_per_serving, true)} a serving` : name;
};

const breakEvenWords = (summary) => {
  const result = summary.break_even;
  if (!result) return "";
  const { break_even_units: units, operating_days: days } = result;
  if (units === null || units === undefined) return "Your price does not cover the plate cost yet";
  const answer = days > 0 ? `${count(Math.ceil(units / days), "plate")} a day` : `${count(units, "plate")} a month`;
  const which = result.versions > 1 && result.name ? ` (${result.name})` : "";
  return crewPayDiffers(summary) ? `${answer}, but Payroll has other crew pay` : answer + which;
};

const permitWords = (permits, today) => {
  if (!permits?.total) return "";
  const open = permits.due_dates || [];
  const late = open.filter((date) => date < today).length;
  const next = open.find((date) => date >= today);
  const due = late ? `, ${late} past due` : next ? `, next due ${shortDate(next)}` : "";
  return `${permits.approved} of ${permits.total} approved${due}`;
};

const checklistWords = (checklist, today) => {
  if (!checklist || (!checklist.done?.length && !checklist.launch_date)) return "";
  const { done, total } = launchProgress(checklist.done || []);
  const days = daysUntil(checklist.launch_date, today);
  const when = days === null ? "" : days > 0 ? `, opens in ${count(days, "day")}` : days === 0 ? ", opens today" : ", opening date passed";
  return `${done} of ${total} done${when}`;
};

const payrollWords = (payroll) => (payroll?.people
  ? `${count(payroll.people, "person", "people")}${payroll.plans > 1 ? ` in ${payroll.plans} places` : ""}, ${dollars(payroll.weekly_cents / 100)} a week`
  : "");

const kitchenWords = (kitchen) => (kitchen?.pieces ? `${count(kitchen.pieces, "piece")}, ${dollars(kitchen.cost)}` : "");

/** Ends the name of a recipe saved from our example, so its made-up price is never taken for real. */
export const EXAMPLE_MARK = " (example)";
const hasOwnRecipe = (recipes) => recipes?.count > 1 || (recipes?.count === 1 && !recipes.name?.endsWith(EXAMPLE_MARK));

/** The owner's plan, in order. `today` is YYYY-MM-DD. */
export const planSteps = (summary, today) => {
  const saved = summary || {};
  const step = (id, title, path, result, done = Boolean(result)) => ({ id, title, path, result, done });
  const checklist = launchProgress(saved.checklist?.done || []);
  return [
    step("truck", "Pick your truck and color", "/paint-shop", saved.design?.vehicle ? getPaintById(saved.design.paint_id).name : ""),
    step("customers", "Decide who you will serve", "/target-customer", groupWords(saved.customers?.groups)),
    step("recipe", "Cost your first recipe", "/recipe-builder", recipeWords(saved.recipes), hasOwnRecipe(saved.recipes)),
    step("break-even", "Find your break-even", "/break-even", breakEvenWords(saved), Number.isFinite(saved.break_even?.break_even_units)),
    step("kitchen", "Fit your kitchen", "/kitchen-builder", kitchenWords(saved.kitchen)),
    step("permits", "List your permits", "/paper-trail", permitWords(saved.permits, today)),
    step("crew", "Plan your crew", "/payroll", payrollWords(saved.payroll)),
    step("checklist", "Work your launch checklist", "/launch-checklist", checklistWords(saved.checklist, today), checklist.done === checklist.total),
  ];
};

/** The step that follows this screen in the plan. Undefined after the last one, and for other tools. */
export const stepAfter = (path) => {
  const steps = planSteps(null, "");
  const at = steps.findIndex((step) => step.path === path);
  return at < 0 ? undefined : steps[at + 1];
};

/** One short line for each tool that keeps something, keyed by its path. */
export const toolStates = (summary, today) => {
  if (!summary) return {};
  const steps = Object.fromEntries(planSteps(summary, today).map((step) => [step.path, step.result]));
  const { design, equipment, dish, training, practice } = summary;
  return {
    ...steps,
    "/paint-shop": design?.vehicle ? [design.name, getPaintById(design.paint_id).name].filter(Boolean).join(", ") : "",
    "/kitchen-outfitter": equipment?.items ? `${count(equipment.items, "piece")}, about ${dollars(equipment.cost)}` : "",
    "/signature-dish": dish?.name || "",
    "/crew-quarters": training?.done ? `${count(training.done, "topic")} trained` : "",
    "/day-one": practice?.answered ? `${practice.right} of ${practice.answered} right` : "",
  };
};
