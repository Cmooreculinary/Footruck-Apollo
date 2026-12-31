import { formatMoney, roundMoney } from "./numbers.mjs";

const amount = (value) => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 0;
};
export const cents = (value) => Math.round(roundMoney(amount(value)) * 100);
const blank = (value) => value === null || value === undefined;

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

// ---------------- the four questions ----------------

// The monthly bills every truck should think about. Permits are asked by the year.
export const BILLS = [
  { id: "parking", label: "Commissary or parking", hint: "A commissary is the licensed kitchen a truck works out of." },
  { id: "insurance", label: "Insurance" },
  { id: "truck", label: "Truck payment" },
  { id: "permits", label: "Permits and licenses", yearly: true, hint: "Type what you pay in a year. We divide by 12." },
  { id: "crew", label: "Crew pay", hint: "Wages only. Payroll taxes are not included." },
  { id: "fuel", label: "Fuel and propane" },
  { id: "phone", label: "Phone and card reader" },
  { id: "marketing", label: "Marketing" },
  { id: "repairs", label: "Repairs to set aside" },
  { id: "owner", label: "Your own pay" },
  { id: "other", label: "Other" },
];
const OTHER_NAMES = { "crew wages": "crew", "phone, card reader and software": "phone" };
const billId = (label) => {
  const key = label.trim().toLowerCase();
  return BILLS.find((bill) => bill.label.toLowerCase() === key)?.id ?? OTHER_NAMES[key];
};

const emptyBills = () => BILLS.map(({ id, label }) => ({ id, label, amount: null }));

// Puts monthly amounts into the list. Names the list does not know keep their own line.
export const billsFromLines = (lines) => {
  const bills = emptyBills();
  lines.forEach((line, index) => {
    const id = billId(line.label);
    const bill = bills.find((item) => item.id === id);
    const yearly = BILLS.find((item) => item.id === id)?.yearly;
    const value = blank(line.amount) ? null : yearly ? roundMoney(line.amount * 12) : line.amount;
    if (bill && bill.amount === null) bill.amount = value;
    else bills.push({ id: `own-${index}`, label: line.label, amount: blank(line.amount) ? null : line.amount });
  });
  return bills;
};

export const isYearly = (bill) => bill.id === "permits";
export const monthlyOf = (bill) => (blank(bill.amount) ? null : isYearly(bill) ? bill.amount / 12 : bill.amount);
export const billsSum = (bills) => roundMoney(bills.reduce((sum, bill) => sum + amount(monthlyOf(bill)), 0));
export const billsTotal = (value) => (value.mode === "total" ? roundMoney(amount(value.total)) : billsSum(value.bills));

// An example so a first visit shows how it works. Each number is marked until the owner changes it.
export const exampleValue = () => {
  const bills = { parking: 800, insurance: 250, truck: 900, permits: 1200, crew: 2400, fuel: 450, phone: 80, marketing: 100, repairs: 150 };
  const value = {
    price: 14, food: 3.6, packaging: 0.48, fee: 3, days: 20, customers: 65, mode: "list", total: null,
    bills: emptyBills().map((bill) => ({ ...bill, amount: bills[bill.id] ?? null })),
  };
  const examples = Object.fromEntries(["price", "food", "packaging", "fee", "days", "customers"].map((key) => [key, true]));
  for (const id of Object.keys(bills)) examples[`bill:${id}`] = true;
  return { ...value, examples };
};

const EXAMPLE_NAMES = { price: "plate price", food: "food cost", packaging: "packaging", fee: "card fee", days: "days open", customers: "customers a day", total: "monthly bills" };
export const stillExample = (value) => Object.keys(value.examples ?? {})
  .filter((key) => !(value.mode === "total" && key.startsWith("bill:")) && !(value.mode === "list" && key === "total"))
  .map((key) => (key.startsWith("bill:") ? BILLS.find((bill) => `bill:${bill.id}` === key).label.toLowerCase() : EXAMPLE_NAMES[key]));

// Blanks every number that is still an example. What the owner typed stays.
export const clearExamples = (value) => {
  const next = { ...value, examples: {}, bills: value.bills.map((bill) => (value.examples?.[`bill:${bill.id}`] ? { ...bill, amount: null } : bill)) };
  for (const key of Object.keys(EXAMPLE_NAMES)) if (value.examples?.[key]) next[key] = null;
  return next;
};

export const fromScenario = (saved) => {
  const lines = saved.fixed_costs ?? [];
  // A list saved with every line blank is still a list.
  const listed = Array.isArray(saved.fixed_costs);
  const plate = saved.plate_costs;
  return {
    price: saved.avg_menu_price ?? null,
    food: plate ? plate.food ?? null : saved.avg_cost_per_plate ?? null,
    packaging: plate?.packaging ?? null,
    fee: plate?.card_fee_percent ?? null,
    days: saved.operating_days || null,
    customers: saved.avg_customers_per_day || null,
    mode: listed ? "list" : "total",
    total: listed ? null : saved.fixed_expenses ?? null,
    bills: billsFromLines(lines),
    examples: {},
  };
};

/** The month of crew pay inside a saved plan. Null when its bills are only a total. */
export const crewPayCounted = (saved) => (Array.isArray(saved?.fixed_costs)
  ? saved.fixed_costs.find((line) => billId(line.label) === "crew")?.amount ?? 0
  : null);

export const cardFee = (value) => roundMoney((amount(value.price) * amount(value.fee)) / 100);
export const plateCost = (value) => (blank(value.food) ? null : roundMoney(amount(value.food) + amount(value.packaging) + cardFee(value)));

export const analyzeValue = (value) => analyzeBreakEven({
  fixedExpenses: billsTotal(value), avgMenuPrice: value.price, avgCostPerPlate: plateCost(value),
  operatingDays: value.days, avgCustomersPerDay: value.customers,
});

export const toScenario = (value, name) => {
  const result = analyzeValue(value);
  return {
    name,
    fixed_expenses: billsTotal(value),
    avg_menu_price: value.price,
    avg_cost_per_plate: plateCost(value),
    operating_days: value.days ?? 0,
    avg_customers_per_day: value.customers ?? 0,
    break_even_units: result.breakEvenUnits,
    projected_sales: result.projectedSales,
    net_profit: result.netProfit,
    fixed_costs: value.mode === "total" ? null : value.bills
      .filter((bill) => !blank(bill.amount) || bill.id.startsWith("own-"))
      .map((bill) => ({ label: bill.label, amount: monthlyOf(bill) })),
    plate_costs: { food: value.food, packaging: value.packaging, card_fee_percent: value.fee },
  };
};

const count = (number) => number.toLocaleString("en-US");
const plates = (number) => `${count(number)} ${number === 1 ? "plate" : "plates"}`;
// "$9,904" for round sums, "$9,904.50" otherwise.
const short = (number) => formatMoney(number).replace(/\.00$/, "");

/** The answer in one sentence (`headline`), and what goes with it. `ok` is false while it cannot be worked out. */
export const answerFor = (value) => {
  const no = (headline, detail = []) => ({ ok: false, headline, detail });
  if (!value.price) return no("Add your plate price to see your answer.");
  if (blank(value.food)) return no("Add what the food on a plate costs to see your answer.");
  const result = analyzeValue(value);
  if (result.breakEvenUnits === null) {
    return no("Each plate costs you as much as it sells for, or more.", ["Raise the price or lower the cost. Selling more will not help."]);
  }
  const bills = billsTotal(value);
  if (!bills) return no("Add your monthly bills to see your answer.");

  const month = result.breakEvenUnits;
  const perDay = result.platesPerDay;
  const detail = [];
  if (perDay === null) {
    detail.push("Add how many days a month you open to see plates a day.");
    return { ok: true, headline: `Sell ${plates(month)} a month to pay your bills.`, detail };
  }
  detail.push(`That is ${plates(month)} a month, open ${value.days} ${value.days === 1 ? "day" : "days"}.`);
  if (value.customers) {
    const net = result.netProfit;
    const customers = `${count(value.customers)} ${value.customers === 1 ? "customer" : "customers"}`;
    detail.push(net >= 0
      ? `At ${customers} a day, one plate each, you have ${short(net)} a month left after these bills.`
      : `At ${customers} a day, one plate each, you are ${short(-net)} a month short.`);
    if (result.marginOfSafety > 0) detail.push(`Sales can drop ${Math.floor(result.marginOfSafety)}% before you lose money.`);
  }
  return { ok: true, headline: `Sell ${plates(perDay)} a day to pay your bills.`, detail };
};

export const notCounted = (value) => {
  const items = ["Income tax and sales tax", "Payroll taxes", "What it costs to get open"];
  const ownPay = value.mode === "list" && value.bills.some((bill) => bill.id === "owner" && bill.amount > 0);
  if (!ownPay) items.push(value.mode === "total" ? "Your own pay, unless it is in your total" : "Your own pay");
  if (value.fee) items.push("Any flat fee for each card swipe");
  else items.push("Card fees");
  if (!value.packaging) items.push("Packaging");
  if (value.mode === "list") {
    const empty = value.bills.filter((bill) => blank(bill.amount) && !["owner", "other"].includes(bill.id)).map((bill) => bill.label.toLowerCase());
    if (empty.length) items.push(`Bills left blank: ${empty.join(", ")}`);
  }
  return items;
};
