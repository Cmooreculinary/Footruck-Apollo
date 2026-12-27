const amount = (value) => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 0;
};
const cents = (value) => Math.round(amount(value) * 100);

// breakEvenUnits is null when each plate loses money: no sales volume can cover the fixed costs.
export const analyzeBreakEven = ({
  fixedExpenses, avgMenuPrice, avgCostPerPlate, operatingDays, avgCustomersPerDay,
}) => {
  const fixed = cents(fixedExpenses);
  const price = cents(avgMenuPrice);
  const plateCost = cents(avgCostPerPlate);
  const days = Math.floor(amount(operatingDays));
  const customers = Math.floor(amount(avgCustomersPerDay));

  const margin = price - plateCost;
  const projectedSales = days * customers;
  const breakEvenUnits = margin > 0 ? Math.ceil(fixed / margin) : null;
  const reachable = breakEvenUnits !== null;

  return {
    contributionMargin: margin / 100,
    projectedSales,
    breakEvenUnits,
    platesPerDay: reachable && days > 0 ? Math.ceil(breakEvenUnits / days) : null,
    totalRevenue: (projectedSales * price) / 100,
    foodCost: (projectedSales * plateCost) / 100,
    netProfit: (projectedSales * margin - fixed) / 100,
    // Share of projected sales that can disappear before the truck loses money.
    marginOfSafety: reachable && projectedSales > 0
      ? ((projectedSales - breakEvenUnits) / projectedSales) * 100
      : null,
  };
};

export const formatDollars = (value) => {
  const text = Math.abs(value).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return value < 0 ? `-$${text}` : `$${text}`;
};
