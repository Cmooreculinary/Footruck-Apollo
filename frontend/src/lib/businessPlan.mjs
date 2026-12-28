import { analyzeBreakEven, formatDollars } from "./breakEven.mjs";
import { summarizeCrew } from "./payrollPlan.mjs";
import { analyzeBudget, isBlank, platesToCoverMonth } from "./startupBudget.mjs";

const CUSTOMER_NAMES = {
  corporate: "Office workers", student: "Students", tourist: "Tourists and visitors", event: "Event goers", families: "Families",
};
const INCOME_NAMES = ["Low", "Medium", "High", "Premium"];

export const fromSavedBudget = (budget) => ({
  oneTime: budget.one_time,
  monthly: budget.monthly,
  contingencyPercent: budget.contingency_percent,
  reserveMonths: budget.reserve_months,
  ownCash: budget.own_cash,
  loanAmount: budget.loan_amount,
  loanRatePercent: budget.loan_rate_percent,
  loanMonths: budget.loan_months,
});

const newestOfEachName = (recipes) => {
  const newest = new Map();
  for (const recipe of recipes) {
    const key = recipe.name.trim().toLowerCase();
    if (!newest.has(key)) newest.set(key, recipe);
  }
  return [...newest.values()];
};
// A cost with no price stays in the plan and says so. It is never dropped or counted as free.
const costRows = (lines) => lines.map((line) => [line.label, isBlank(line.amount) ? "Not priced yet" : formatDollars(line.amount)]);

// Turns saved work into sections. Anything not saved is listed as missing, never filled in for the owner.
export const buildBusinessPlan = ({
  design, kitchen, budget, break_even: breakEven, customers, dish, payroll, recipes, permits,
}) => {
  const notes = budget?.notes ?? {};
  const missing = [];
  const section = (title, need, { text = [], rows = [] }) => {
    const words = text.filter(Boolean);
    if (!words.length && !rows.length) missing.push(need);
    return { title, text: words, rows };
  };

  const totals = budget && analyzeBudget(fromSavedBudget(budget));
  const menu = newestOfEachName(recipes);
  const sales = breakEven && analyzeBreakEven({
    fixedExpenses: breakEven.fixed_expenses,
    avgMenuPrice: breakEven.avg_menu_price,
    avgCostPerPlate: breakEven.avg_cost_per_plate,
    operatingDays: breakEven.operating_days,
    avgCustomersPerDay: breakEven.avg_customers_per_day,
  });
  const cover = totals && platesToCoverMonth(totals.monthlyTotal, breakEven);

  const sections = [
    section("The business", "Describe the business in your own words (Real Budget page)", { text: [notes.concept] }),
    section("The owner", "Tell the lender about your background (Real Budget page)", { text: [notes.owner_background] }),
    section("Customers", "Pick your customers (Your Customers)", {
      rows: customers ? [
        ["Who we serve", customers.archetypes.map((id) => CUSTOMER_NAMES[id] ?? id).join(", ")],
        ["Ages", customers.age_range.join(" to ")],
        ["Income level", INCOME_NAMES[customers.income_level] ?? ""],
      ].filter(([, value]) => value) : [],
    }),
    section("Where we will sell", "Say where you will park and sell (Real Budget page)", { text: [notes.locations] }),
    section("Menu", "Save a recipe or a signature dish", {
      text: [dish && [dish.name, dish.narrative].filter(Boolean).join(": ")],
      rows: menu.map((recipe) => [recipe.name, `${formatDollars(recipe.cost_per_serving)} ingredient cost a serving`]),
    }),
    section("Marketing", "Say how customers will find you (Real Budget page)", { text: [notes.marketing] }),
    section("Truck and equipment", "Save a truck design or a kitchen layout", {
      rows: [
        design && ["Name on the truck", design.business_name],
        kitchen && ["Pieces of equipment planned", String(kitchen.equipment.length)],
        kitchen?.estimated_cost && ["Equipment estimate (before quotes)", formatDollars(kitchen.estimated_cost)],
      ].filter((row) => row && row[1]),
    }),
    section("Crew", "Save a crew schedule (Payroll)", {
      rows: payroll ? [
        ["Crew members", String(payroll.crew_schedule.length)],
        ["Planned wages a week, with overtime, before payroll taxes", formatDollars(summarizeCrew(payroll.crew_schedule).wages / 100)],
      ] : [],
    }),
    section("Permits", "List your permits (Permits)", {
      rows: permits.map((permit) => [permit.name, { complete: "Approved", in_progress: "Applied or booked" }[permit.status] ?? "Not started"]),
    }),
    section("Money needed to open", "Fill in your one-time costs (Real Budget page)", {
      rows: totals?.oneTimeTotal ? [
        ...costRows(budget.one_time),
        isBlank(budget.contingency_percent)
          ? ["Set aside for surprises", "Not decided yet"]
          : [`Set aside for surprises (${budget.contingency_percent}%)`, formatDollars(totals.contingency)],
        isBlank(budget.reserve_months)
          ? ["Cash to cover the first months of bills", "Not decided yet"]
          : [`Cash to cover ${budget.reserve_months} months of ${totals.monthlyIncomplete ? "the bills priced so far" : "bills"}`, formatDollars(totals.reserve)],
        [totals.neededIncomplete ? "Total so far, not the full cost" : "Total needed", formatDollars(totals.needed)],
      ] : [],
    }),
    section("Where the money comes from", "Fill in your own cash and any loan (Real Budget page)", {
      rows: totals?.funding ? [
        ["Owner's cash", isBlank(budget.own_cash) ? "Not entered yet" : formatDollars(budget.own_cash)],
        budget.loan_amount > 0 && ["Loan requested", formatDollars(budget.loan_amount)],
        totals.loanPayment > 0 && ["Loan payment a month", `${formatDollars(totals.loanPayment)} (${isBlank(budget.loan_rate_percent) ? "before interest, " : `${budget.loan_rate_percent}% `}for ${budget.loan_months} months)`],
        totals.gap > 0 && [totals.neededIncomplete ? "Still to find, before the missing costs" : "Still to find", formatDollars(totals.gap)],
      ].filter(Boolean) : [],
    }),
    section("Monthly bills", "Fill in your monthly costs (Real Budget page)", {
      rows: totals?.monthlyTotal ? [
        ...costRows(budget.monthly),
        totals.loanPayment > 0 && ["Loan payment", formatDollars(totals.loanPayment)],
        [totals.monthlyIncomplete ? "Total a month so far, not the full cost" : "Total a month", formatDollars(totals.monthlyTotal)],
      ].filter(Boolean) : [],
    }),
    section("Sales needed", "Save your prices and plate cost (Break-Even)", {
      rows: sales ? [
        ["Plate price", formatDollars(breakEven.avg_menu_price)],
        ["What a plate costs you", formatDollars(breakEven.avg_cost_per_plate)],
        cover && [`Plates a month to cover the bills ${totals.monthlyIncomplete ? "priced so far" : "above"}`, cover.plates.toLocaleString("en-US")],
        cover?.perDay && [`Plates a day, open ${breakEven.operating_days} days a month`, cover.perDay.toLocaleString("en-US")],
        ["Plates the owner expects to sell a month", sales.projectedSales.toLocaleString("en-US")],
      ].filter(Boolean) : [],
    }),
  ];
  const unpriced = (labels) => `${labels.join(", ")}. Enter a price, enter 0 if it is free, or remove it (Real Budget page)`;
  if (totals?.oneTimeTotal && totals.unpricedOneTime.length) missing.push(`One-time costs with no price: ${unpriced(totals.unpricedOneTime)}`);
  if (totals?.monthlyTotal && totals.unpricedMonthly.length) missing.push(`Monthly bills with no price: ${unpriced(totals.unpricedMonthly)}`);
  if (totals?.oneTimeTotal && isBlank(budget.contingency_percent)) missing.push("Say how much extra to set aside for surprises (Real Budget page)");
  if (totals?.oneTimeTotal && isBlank(budget.reserve_months)) missing.push("Say how many months of bills to keep in cash (Real Budget page)");
  if (budget?.loan_amount > 0 && isBlank(budget.loan_rate_percent)) missing.push("Add the loan's interest rate (Real Budget page)");
  if (budget?.loan_amount > 0 && totals.loanPayment === null) missing.push("Say how many months the loan runs (Real Budget page)");
  if (breakEven && sales.contributionMargin <= 0) missing.push("Your plates cost more than their price. Fix this before you show a lender");

  return {
    name: notes.business_name || design?.business_name || "My food truck",
    sections: sections.filter((item) => item.text.length || item.rows.length),
    missing,
  };
};
