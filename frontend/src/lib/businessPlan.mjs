import { analyzeBreakEven, formatDollars } from "./breakEven.mjs";
import { summarizeCrew } from "./payrollPlan.mjs";
import { analyzeBudget, platesToCoverMonth } from "./startupBudget.mjs";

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
const filledLines = (lines) => lines.filter((line) => line.amount > 0).map((line) => [line.label, formatDollars(line.amount)]);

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
    section("Customers", "Pick your customers (Customer Profiling)", {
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
    section("Crew", "Save a crew schedule (Payroll Planning)", {
      rows: payroll ? [
        ["Crew members", String(payroll.crew_schedule.length)],
        ["Planned wages a week, before payroll taxes", formatDollars(summarizeCrew(payroll.crew_schedule).wages / 100)],
      ] : [],
    }),
    section("Permits", "List your permits (Permits Navigator)", {
      rows: permits.map((permit) => [permit.name, { complete: "Approved", in_progress: "Applied or booked" }[permit.status] ?? "Not started"]),
    }),
    section("Money needed to open", "Fill in your one-time costs (Real Budget page)", {
      rows: totals?.oneTimeTotal ? [
        ...filledLines(budget.one_time),
        [`Set aside for surprises (${budget.contingency_percent}%)`, formatDollars(totals.contingency)],
        [`Cash to cover ${budget.reserve_months} months of bills`, formatDollars(totals.reserve)],
        ["Total needed", formatDollars(totals.needed)],
      ] : [],
    }),
    section("Where the money comes from", "Fill in your own cash and any loan (Real Budget page)", {
      rows: totals?.funding ? [
        ["Owner's cash", formatDollars(budget.own_cash)],
        budget.loan_amount > 0 && ["Loan requested", formatDollars(budget.loan_amount)],
        totals.loanPayment > 0 && ["Loan payment a month", `${formatDollars(totals.loanPayment)} (${budget.loan_rate_percent}% for ${budget.loan_months} months)`],
        totals.gap > 0 && ["Still to find", formatDollars(totals.gap)],
      ].filter(Boolean) : [],
    }),
    section("Monthly bills", "Fill in your monthly costs (Real Budget page)", {
      rows: totals?.monthlyTotal ? [
        ...filledLines(budget.monthly),
        totals.loanPayment > 0 && ["Loan payment", formatDollars(totals.loanPayment)],
        ["Total a month", formatDollars(totals.monthlyTotal)],
      ].filter(Boolean) : [],
    }),
    section("Sales needed", "Save your prices and plate cost (Break-Even Analyzer)", {
      rows: sales ? [
        ["Average menu price", formatDollars(breakEven.avg_menu_price)],
        ["Average cost of a plate", formatDollars(breakEven.avg_cost_per_plate)],
        cover && ["Plates a month to cover the bills above", cover.plates.toLocaleString("en-US")],
        cover?.perDay && [`Plates a day, open ${breakEven.operating_days} days a month`, cover.perDay.toLocaleString("en-US")],
        ["Plates the owner expects to sell a month", sales.projectedSales.toLocaleString("en-US")],
      ].filter(Boolean) : [],
    }),
  ];
  if (budget?.loan_amount > 0 && totals.loanPayment === null) missing.push("Say how many months the loan runs (Real Budget page)");
  if (breakEven && sales.contributionMargin <= 0) missing.push("Your plates cost more than their price. Fix this before you show a lender");

  return {
    name: notes.business_name || design?.business_name || "My food truck",
    sections: sections.filter((item) => item.text.length || item.rows.length),
    missing,
  };
};
