import { createPdf } from "./base.js";
import { costRecipe, formatBuy, formatCost, formatMinutes, formatPrice, formatQty, keepShare, lineTotal, perUnit } from "../recipeMath.mjs";

/** A recipe as it is saved, on paper. `options` go to createPdf (tests pass fonts). */
export const buildRecipePdf = async (recipe, options = {}) => {
  const servings = recipe.batch_yield;
  const cost = costRecipe({ ingredients: recipe.ingredients, batchYield: servings, wastePercent: recipe.waste_percent });
  const keep = keepShare(recipe.waste_percent) ?? 1;
  const doc = await createPdf({ title: recipe.name, subtitle: "Recipe", ...options });

  doc.keyValue("Servings per batch", String(servings));
  if (recipe.prep_time) doc.keyValue("Prep time", formatMinutes(recipe.prep_time));
  if (recipe.cook_time) doc.keyValue("Cook time", formatMinutes(recipe.cook_time));
  doc.keyValue("Waste (trimmed away or lost)", `${recipe.waste_percent}%`)
    .keyValue("Batch cost", formatCost(cost.total), { bold: true })
    .keyValue("Cost per serving", formatCost(cost.costPerServing), { bold: true });

  doc.section("Ingredients").table({
    columns: [
      { header: "Ingredient", width: 2.4 },
      { header: "Recipe needs", width: 1.3, align: "right" },
      { header: "Buy", width: 1.3, align: "right" },
      { header: "Price", width: 1.5, align: "right" },
      { header: "Cost", width: 1, align: "right" },
    ],
    rows: recipe.ingredients.map((item) => [
      item.name,
      formatQty(item.qty, item.unit),
      formatBuy(item.qty / keep, item.unit),
      item.unitCost > 0 ? `${formatPrice(item.unitCost)} ${perUnit(item.unit)}` : "No price",
      item.unitCost > 0 ? formatCost(lineTotal(item) / keep) : "—",
    ]),
    foot: [["Total", "", "", "", formatCost(cost.total)]],
  });
  if (recipe.ingredients.some((item) => !(item.unitCost > 0))) doc.text("Some ingredients have no price, so the real cost is higher.");

  if (recipe.steps.length) {
    doc.section("Method");
    recipe.steps.forEach((step, index) => {
      const details = [step.time && `Time: ${step.time}`, step.temp && `Temperature: ${step.temp}`].filter(Boolean).join("   ");
      doc.text(`${index + 1}. ${step.title || "Step"}`, { bold: true, after: 2 });
      if (details) doc.text(details, { size: 10, gray: 70, after: 2 });
      if (step.content) doc.text(step.content);
      doc.space(4);
    });
  }
  return doc;
};

export const saveRecipePdf = async (recipe) => (await buildRecipePdf(recipe)).save(recipe.name);
