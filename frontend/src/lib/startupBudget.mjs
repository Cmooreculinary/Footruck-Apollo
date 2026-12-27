const amount = (value) => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 0;
};
const cents = (value) => Math.round(amount(value) * 100);
const sumLines = (lines) => lines.reduce((sum, line) => sum + cents(line.amount), 0);

// Suggested lines to fill in. They start empty: real quotes only, never sample prices.
export const ONE_TIME_LINES = [
  "Truck or trailer", "Kitchen equipment", "Hood and fire suppression", "Paint and signs", "Permits and licenses",
  "Generator and propane", "Smallwares and supplies", "Opening food stock", "Deposits (commissary, insurance)",
];
export const MONTHLY_LINES = [
  "Commissary or parking", "Insurance", "Fuel and propane", "Crew wages", "Phone, card reader and software", "Marketing",
];

// Blank means not answered yet. A typed 0 is a real answer.
export const isBlank = (value) => value === null || value === undefined || value === "";
const blankLabels = (lines) => lines.filter((line) => isBlank(line.amount) && line.label.trim()).map((line) => line.label.trim());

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
  const contingency = Math.round(oneTimeTotal * (amount(contingencyPercent) / 100));
  const loan = cents(loanAmount);
  const loanPayment = monthlyLoanPayment(loan, loanRatePercent, loanMonths);
  const monthlyTotal = sumLines(monthly) + (loanPayment ?? 0);
  const reserve = Math.round(monthlyTotal * amount(reserveMonths));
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
