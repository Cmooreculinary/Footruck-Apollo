import { formatMoney, formatNumber } from "./numbers.mjs";

export const DEFAULT_WASTE_PERCENT = 5;
export const MAX_WASTE_PERCENT = 90;

export const UNITS = ["lb", "oz", "kg", "g", "gal", "qt", "cup", "fl oz", "L", "ml", "each", "bunch", "bag", "case"];

// How many grams or millilitres one of each unit is. Weights never turn into volumes.
const WEIGHT = { lb: 453.59237, oz: 28.349523125, kg: 1000, g: 1 };
const VOLUME = { gal: 3785.411784, qt: 946.352946, cup: 236.5882365, "fl oz": 29.5735295625, l: 1000, ml: 1 };
// Spellings found in recipes typed before there was a list.
const SPELLINGS = { lbs: "lb", pound: "lb", pounds: "lb", ounce: "oz", ounces: "oz", kgs: "kg", gram: "g", grams: "g", gallon: "gal", gallons: "gal", quart: "qt", quarts: "qt", cups: "cup", liter: "l", liters: "l", bags: "bag", cases: "case", bunches: "bunch" };
const unitKey = (unit) => {
  const text = String(unit ?? "").trim().toLowerCase();
  return SPELLINGS[text] || text;
};

const amount = (value) => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 0;
};

/** The same amount in another unit, or null when one cannot be turned into the other. */
export const convertAmount = (value, from, to) => {
  const a = unitKey(from);
  const b = unitKey(to);
  if (a === b) return value;
  const table = [WEIGHT, VOLUME].find((units) => a in units && b in units);
  return table ? (value * table[a]) / table[b] : null;
};

/** "I paid $45 for 40 lb" as a price for one `unit`, or null when it cannot be worked out. */
export const pricePerUnit = ({ paid, size, packUnit, unit }) => {
  if (!(typeof paid === "number" && paid >= 0) || !(typeof size === "number" && size > 0)) return null;
  const units = convertAmount(size, packUnit, unit);
  if (!units) return null;
  // Short enough to read in the price box: 0.04583, not 0.045833333.
  const price = paid / units;
  return Number(price < 1 ? price.toPrecision(4) : price.toFixed(4));
};

/** The share of what you buy that ends up in the food, or null when the waste number cannot be used. */
export const keepShare = (wastePercent) => {
  if (wastePercent === null || wastePercent === "") return 1;
  const waste = Number(wastePercent);
  return waste >= 0 && waste <= MAX_WASTE_PERCENT ? 1 - waste / 100 : null;
};

/** Price of the amount the recipe uses, before waste. */
export const lineTotal = (ingredient) => amount(ingredient.qty) * amount(ingredient.unitCost);

// Waste is the share trimmed away or lost, so to end up with 4.5 lb at 30% you buy 4.5 / 0.70.
export const costRecipe = ({ ingredients, batchYield, wastePercent = DEFAULT_WASTE_PERCENT }) => {
  const subtotal = ingredients.reduce((sum, ingredient) => sum + lineTotal(ingredient), 0);
  const keep = keepShare(wastePercent);
  if (keep === null) return { subtotal, waste: null, total: null, costPerServing: null };
  const total = subtotal / keep;
  const servings = amount(batchYield);
  return { subtotal, waste: total - subtotal, total, costPerServing: servings > 0 ? total / servings : null };
};

// Scales a saved recipe to a new number of servings. Returns null when a number is missing or unusable.
export const scaleRecipe = (recipe, targetServings) => {
  const baseServings = amount(recipe?.batch_yield);
  const target = Number(targetServings);
  const wastePercent = recipe?.waste_percent ?? DEFAULT_WASTE_PERCENT;
  const keep = keepShare(wastePercent);
  if (!baseServings || !Number.isInteger(target) || target < 1 || keep === null) return null;

  const factor = target / baseServings;
  const ingredients = (recipe.ingredients || []).map((ingredient) => ({
    name: ingredient.name,
    unit: ingredient.unit,
    original: amount(ingredient.qty),
    target: amount(ingredient.qty) * factor,
    buy: (amount(ingredient.qty) * factor) / keep,
    cost: (lineTotal(ingredient) * factor) / keep,
    priced: amount(ingredient.unitCost) > 0,
  }));
  const totalCost = ingredients.reduce((sum, ingredient) => sum + ingredient.cost, 0);
  return { factor, wastePercent: Number(wastePercent) || 0, baseServings, targetServings: target, ingredients, totalCost, costPerServing: totalCost / target };
};

// Older versions of the app stored every save, so keep only the newest of each name.
export const newestRecipes = (recipes) => {
  const byName = new Map();
  [...recipes]
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
    .forEach((recipe) => {
      const key = recipe.name.trim().toLowerCase();
      if (!byName.has(key)) byName.set(key, recipe);
    });
  return [...byName.values()];
};

/** "Chili (2)", or the next number no saved recipe has. */
export const freeName = (name, recipes) => {
  const taken = new Set(recipes.map((recipe) => recipe.name.trim().toLowerCase()));
  let number = 2;
  while (taken.has(`${name.trim()} (${number})`.toLowerCase())) number += 1;
  return `${name.trim()} (${number})`;
};

export const nextId = (rows) => rows.reduce((max, row) => Math.max(max, Number(row.id) || 0), 0) + 1;

// A small part of a big unit reads better in the small one: 0.004 kg is 4 g.
const SMALLER = { kg: "g", lb: "oz", l: "ml", gal: "fl oz", qt: "fl oz", cup: "fl oz" };

// And a big amount in the big one, on a shopping list: 366 oz is 22.9 lb. [unit, from this much].
const LARGER = {
  g: [["kg", 2000]], oz: [["lb", 48]], ml: [["L", 2000]],
  "fl oz": [["gal", 512], ["qt", 64]], cup: [["gal", 64], ["qt", 8]], qt: [["gal", 16]],
};
const MANY = { bunch: "bunches", bag: "bags", case: "cases", cup: "cups" };

/** An amount with its unit, never shown as 0 when there is some. `shopping` turns 366 oz into 22.88 lb. */
export const formatQty = (value, unit = "", { shopping = false } = {}) => {
  const better = (value > 0 && value < 0.1 && SMALLER[unitKey(unit)])
    || (shopping && LARGER[unitKey(unit)]?.find(([, from]) => value >= from)?.[0]);
  const shown = better ? convertAmount(value, unit, better) : value;
  const counted = shown <= 1 ? unit : MANY[unitKey(unit)] || unit;
  return `${formatNumber(shown)} ${better || (unitKey(unit) === "each" ? "" : counted)}`.trim();
};

const SOLD_WHOLE = new Set(["each", "bunch", "bag", "case"]);
/** Nobody can buy 11.43 rolls: 12. */
export const isRoundedUp = (value, unit) => SOLD_WHOLE.has(unitKey(unit)) && Math.ceil(value - 1e-9) !== value;
export const formatBuy = (value, unit, options) => formatQty(SOLD_WHOLE.has(unitKey(unit)) ? Math.ceil(value - 1e-9) : value, unit, options);

/** "per lb", or "each" for things that are counted. */
export const perUnit = (unit) => (unitKey(unit) === "each" ? "each" : `per ${unit || "unit"}`);

/** Money for a line or a price: a few cents or less keeps its digits. */
export const formatPrice = (value) => (
  value > 0 && value < 0.1 ? `$${value.toLocaleString("en-US", { maximumSignificantDigits: 3 })}` : formatMoney(value)
);
export const formatCost = (value) => (value > 0 && value < 0.005 ? "under $0.01" : formatMoney(value));

export const formatMinutes = (minutes) => {
  const total = Math.round(amount(minutes));
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (!hours) return `${rest} min`;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
};
