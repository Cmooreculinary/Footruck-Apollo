import { equipmentById } from "../config/equipment.js";
import { BILLS, billsTotal, cents, fromScenario, isYearly, monthlyOf, toScenario } from "./breakEven.mjs";
import { roundMoney } from "./numbers.mjs";

const amount = (value) => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 0;
};
const sumLines = (lines) => lines.reduce((sum, line) => sum + cents(line.amount), 0);

// Suggested lines to fill in. They start empty: real quotes only, never sample prices.
export const ONE_TIME_LINES = [
  "Truck or trailer", "Kitchen equipment", "Hood and fire suppression", "Paint and signs", "Permits and licenses",
  "Generator and propane", "Smallwares and supplies", "Opening food stock", "Deposits (commissary, insurance)",
];

const IN_KITCHEN = {
  "Hood and fire suppression": (piece) => piece.level === "overhead" || piece.fireSystem,
  "Generator and propane": (piece) => piece.art === "generator" || piece.art === "propane",
};
/** One-time costs the kitchen estimate already holds, while the budget uses that estimate: they would count twice. */
export const alreadyInKitchen = (lines, kitchen) => {
  const amountOf = (label) => lines.find((line) => line.label === label)?.amount;
  const estimate = Number(kitchen?.estimated_cost) || 0;
  if (!estimate || Math.abs(Number(amountOf("Kitchen equipment")) - estimate) > 0.5) return [];
  const pieces = (kitchen.equipment || []).map((item) => equipmentById(item.equipmentId)).filter(Boolean);
  return Object.keys(IN_KITCHEN).filter((label) => amountOf(label) > 0 && pieces.some(IN_KITCHEN[label]));
};

// The same names Break-Even uses, so bills copy across cleanly. The loan payment is worked out here.
export const MONTHLY_LINES = BILLS.map((bill) => bill.label).filter((label) => !["Truck payment", "Other"].includes(label));
export const LOAN_LINE = "Loan payment";

// Blank means not answered yet. A typed 0 is a real answer.
export const isBlank = (value) => value === null || value === undefined || value === "";
const blankLabels = (lines) => lines.filter((line) => isBlank(line.amount) && line.label.trim()).map((line) => line.label.trim());

// Whole cents, halves up. 15 digits first, as roundMoney does: 25 cents times 5.1 months is 127.49999999999999 inside the computer.
const wholeCents = (value) => Math.round(Number(value.toPrecision(15)));

// Fixed monthly payment in cents. Null when the loan has no length yet.
export const monthlyLoanPayment = (loanCents, ratePercent, months) => {
  if (!loanCents) return 0;
  const count = Math.floor(amount(months));
  if (!count) return null;
  const rate = amount(ratePercent) / 100 / 12;
  return Math.round(rate ? (loanCents * rate) / (1 - (1 + rate) ** -count) : loanCents / count);
};

export const analyzeBudget = ({
  oneTime, monthly, contingencyPercent, reserveMonths, ownCash, loanAmount, loanRatePercent, loanMonths,
}) => {
  const oneTimeTotal = sumLines(oneTime);
  const contingency = wholeCents((oneTimeTotal * amount(contingencyPercent)) / 100);
  const loan = cents(loanAmount);
  const loanPayment = monthlyLoanPayment(loan, loanRatePercent, loanMonths);
  const monthlyTotal = sumLines(monthly) + (loanPayment ?? 0);
  const reserve = wholeCents(monthlyTotal * amount(reserveMonths));
  const needed = oneTimeTotal + contingency + reserve;
  const funding = cents(ownCash) + loan;
  const unpricedOneTime = blankLabels(oneTime);
  const unpricedMonthly = blankLabels(monthly);
  const monthlyIncomplete = unpricedMonthly.length > 0 || (loan > 0 && (loanPayment === null || isBlank(loanRatePercent)));
  // Cash left on opening day, if the surprises money is spent too.
  const openingCash = funding - oneTimeTotal - contingency;
  return {
    oneTimeTotal: oneTimeTotal / 100,
    contingency: contingency / 100,
    loanPayment: loanPayment === null ? null : loanPayment / 100,
    monthlyTotal: monthlyTotal / 100,
    reserve: reserve / 100,
    needed: needed / 100,
    funding: funding / 100,
    gap: (needed - funding) / 100,
    openingCash: openingCash / 100,
    unpricedOneTime,
    unpricedMonthly,
    monthlyIncomplete,
    neededIncomplete: unpricedOneTime.length > 0 || isBlank(contingencyPercent) || isBlank(reserveMonths)
      || (monthlyIncomplete && amount(reserveMonths) > 0),
    monthsCovered: monthlyTotal > 0 ? Math.max(0, openingCash) / monthlyTotal : null,
  };
};

// Compares the saved break-even numbers with the costs in this budget.
export const platesToCoverMonth = (monthlyTotal, breakEven) => {
  if (!breakEven) return null;
  const margin = cents(breakEven.avg_menu_price) - cents(breakEven.avg_cost_per_plate);
  if (margin <= 0) return null;
  const plates = Math.ceil(cents(monthlyTotal) / margin);
  const days = Math.floor(amount(breakEven.operating_days));
  return { plates, perDay: days ? Math.ceil(plates / days) : null };
};

// Break-Even's bills as budget lines. A loan entered here is not copied a second time.
export const linesFromBreakEven = (saved, { hasLoan = false } = {}) => {
  const lines = saved.fixed_costs?.length
    ? saved.fixed_costs
    : [{ label: "All monthly bills", amount: saved.fixed_expenses }];
  return lines
    .filter((line) => !(hasLoan && line.label === LOAN_LINE))
    .map((line) => ({ label: line.label, amount: isBlank(line.amount) ? "" : roundMoney(line.amount) }));
};

// The same Break-Even version with this budget's bills, loan payment included, and its answer redone.
export const breakEvenWithBills = (saved, lines, loanPayment) => {
  const value = fromScenario(saved);
  const before = new Map((saved.fixed_costs ?? []).map((line) => [line.label, line.amount]));
  const bills = lines
    .filter((line) => !(loanPayment > 0 && line.label === LOAN_LINE))
    .map((line) => {
      const old = before.get(line.label);
      const given = isBlank(line.amount) ? null : Number(line.amount);
      // Keep the unrounded figure (a year ÷ 12) when only the rounding differs.
      return { label: line.label, amount: given !== null && !isBlank(old) && roundMoney(old) === given ? old : given };
    });
  if (loanPayment > 0) bills.push({ label: LOAN_LINE, amount: loanPayment });
  const next = {
    ...value,
    mode: "list",
    bills: bills.map((line, index) => {
      const known = BILLS.find((bill) => bill.label === line.label);
      const bill = { id: known?.id ?? `own-${index}`, label: line.label, amount: line.amount };
      return isYearly(bill) && line.amount !== null ? { ...bill, amount: line.amount * 12 } : bill;
    }),
  };
  return { scenario: toScenario(next, saved.name), total: billsTotal(next), monthly: next.bills.map(monthlyOf) };
};

// Both a loan here and a truck payment among the bills is often the same money twice.
export const countsTruckTwice = (lines, loanPayment) => loanPayment > 0
  && lines.some((line) => line.label === "Truck payment" && amount(line.amount) > 0);
