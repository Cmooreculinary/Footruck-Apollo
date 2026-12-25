export const DEFAULT_WASTE_PERCENT = 5;

const amount = (value) => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 0;
};

export const lineTotal = (ingredient) => amount(ingredient.qty) * amount(ingredient.unitCost);

export const costRecipe = ({ ingredients, batchYield, wastePercent = DEFAULT_WASTE_PERCENT }) => {
  const subtotal = ingredients.reduce((sum, ingredient) => sum + lineTotal(ingredient), 0);
  const waste = subtotal * (amount(wastePercent) / 100);
  const total = subtotal + waste;
  const servings = amount(batchYield);
  return { subtotal, waste, total, costPerServing: servings > 0 ? total / servings : null };
};

// Scales a saved recipe to a new number of servings. Returns null when either count is missing.
export const scaleRecipe = (recipe, targetServings) => {
  const baseServings = amount(recipe?.batch_yield);
  const target = Math.floor(amount(targetServings));
  if (!baseServings || !target) return null;

  const factor = target / baseServings;
  const wastePercent = amount(recipe.waste_percent ?? DEFAULT_WASTE_PERCENT);
  const ingredients = (recipe.ingredients || []).map((ingredient) => {
    const scaled = amount(ingredient.qty) * factor;
    return {
      name: ingredient.name,
      unit: ingredient.unit,
      original: amount(ingredient.qty),
      target: scaled,
      buy: scaled * (1 + wastePercent / 100),
      cost: lineTotal(ingredient) * factor * (1 + wastePercent / 100),
      priced: amount(ingredient.unitCost) > 0,
    };
  });
  const totalCost = ingredients.reduce((sum, ingredient) => sum + ingredient.cost, 0);
  return { factor, wastePercent, baseServings, targetServings: target, ingredients, totalCost, costPerServing: totalCost / target };
};

// Every save is stored, so keep only the newest version of each recipe name.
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

export const nextId = (rows) => rows.reduce((max, row) => Math.max(max, Number(row.id) || 0), 0) + 1;

export const formatQty = (value) => value.toLocaleString("en-US", { maximumFractionDigits: 2 });

export const formatMinutes = (minutes) => {
  const total = Math.round(amount(minutes));
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (!hours) return `${rest} min`;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
};
