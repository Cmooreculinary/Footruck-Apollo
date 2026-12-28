import React, { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Printer, Trash2 } from "lucide-react";
import { toast } from "sonner";
import PageShell, { cardClass, fieldClass, primaryButton, secondaryButton } from "@/components/PageShell";
import NumberField from "@/components/NumberField";
import useDraft from "@/hooks/useDraft";
import { useAuth } from "@/contexts/AuthContext";
import { apiClient } from "@/lib/api";
import { undoToast } from "@/lib/undoToast";
import { formatBuy, formatCost, formatMinutes, formatQty, isRoundedUp, newestRecipes, scaleRecipe } from "@/lib/recipeMath.mjs";

// The server keeps this many, and stores showroom builds in the same place under this name.
const KEPT_BATCHES = 20;
const EQUIPMENT_BUILD = "Equipment Build";
const sameName = (first, second) => first.trim().toLowerCase() === second.trim().toLowerCase();
const savedOn = (batch) => batch.ingredients?.[0]?.saved_on || batch.created_at;

const ScalingPrepCalculator = () => {
  const { loading: checking, draftOwner } = useAuth();
  const [params, setParams] = useSearchParams();
  const [recipes, setRecipes] = useState(null);
  const [batches, setBatches] = useState([]);
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const busy = useRef(false);
  const choice = useDraft("scaling", { recipeId: "", servings: null });

  useEffect(() => {
    if (checking) return undefined;
    let current = true;
    setRecipes(null);
    setLoadError("");
    Promise.all([apiClient.getRecipes(), apiClient.getScaledBatches()])
      .then(([saved, savedBatches]) => {
        if (!current) return;
        setBatches(savedBatches.filter((batch) => batch.recipe_name !== EQUIPMENT_BUILD));
        setRecipes(newestRecipes(saved));
      })
      .catch((error) => { if (current) setLoadError(error.message); });
    return () => { current = false; };
  }, [checking, draftOwner, attempt]);

  const ready = Boolean(recipes) && choice.ready;
  const find = (id) => recipes?.find((item) => item.id === id);
  const recipe = ready ? find(params.get("recipe")) || find(choice.value.recipeId) || recipes[0] : undefined;
  // Until the owner types a number, a recipe shows its own batch size.
  const servings = recipe && (choice.value.recipeId === recipe.id ? choice.value.servings : recipe.batch_yield);
  const whole = Number.isInteger(servings) && servings >= 1 && servings <= 100000;
  const scaled = recipe && whole ? scaleRecipe(recipe, servings) : null;
  const times = recipe && [recipe.prep_time && `${formatMinutes(recipe.prep_time)} to prep`, recipe.cook_time && `${formatMinutes(recipe.cook_time)} to cook`]
    .filter(Boolean).join(" and ");
  const unpriced = scaled?.ingredients.filter((item) => !item.priced).map((item) => item.name) || [];
  const alreadySaved = scaled && batches[0] && sameName(batches[0].recipe_name, recipe.name)
    && batches[0].target_servings === scaled.targetServings && batches[0].total_batch_cost === Number(scaled.totalCost.toFixed(2));

  const choose = (recipeId, count) => {
    choice.setValue({ recipeId, servings: count });
    if (params.has("recipe")) setParams({}, { replace: true });
  };

  const saveBatch = async () => {
    if (busy.current) return;
    busy.current = true;
    setIsSaving(true);
    try {
      const saved = await apiClient.saveScaledBatch({
        recipe_name: recipe.name,
        target_servings: scaled.targetServings,
        total_batch_cost: Number(scaled.totalCost.toFixed(2)),
        cost_per_unit: Number(scaled.costPerServing.toFixed(4)),
        prep_time_hours: recipe.prep_time / 60,
        ingredients: scaled.ingredients,
      });
      setBatches((current) => [saved, ...current].slice(0, KEPT_BATCHES));
      toast.success(apiClient.mode === "account" ? "Saved in your account" : "Saved on this device");
    } catch (error) {
      toast.error("Not saved", { description: error.message });
    } finally {
      busy.current = false;
      setIsSaving(false);
    }
  };

  const deleteBatch = async (batch) => {
    try {
      await apiClient.deleteScaledBatch(batch.id);
      setBatches((current) => current.filter((item) => item.id !== batch.id));
      undoToast(`Deleted ${batch.recipe_name}, ${batch.target_servings} servings`, async () => {
        const { id, created_at, ...fields } = batch;
        // Keep the day it was first saved.
        const ingredients = batch.ingredients.map((item, index) => (index ? item : { ...item, saved_on: savedOn(batch) }));
        try {
          const back = await apiClient.saveScaledBatch({ ...fields, ingredients });
          setBatches((current) => [back, ...current].sort((a, b) => String(savedOn(b)).localeCompare(String(savedOn(a)))));
        } catch (error) {
          toast.error("Could not bring it back", { description: error.message });
        }
      });
    } catch (error) {
      toast.error("Not deleted", { description: error.message });
    }
  };

  return (
    <PageShell path="/scaling-prep" wide intro="Pick a recipe, say how many servings, and get your shopping list and cost.">
      {loadError && (
        <div role="alert" className={cardClass}>
          <p className="text-red-300">Your recipes could not be loaded. {loadError}</p>
          <button type="button" className={`${secondaryButton} mt-3`} onClick={() => setAttempt((count) => count + 1)}>Try again</button>
        </div>
      )}
      {!loadError && !ready && <p role="status" className="text-zinc-400">Loading your recipes…</p>}
      {ready && recipes.length === 0 && (
        <div className={cardClass} data-testid="no-recipes">
          <p className="font-bold">No saved recipes yet</p>
          <p className="mt-1 text-zinc-400">Save a recipe first, then come back to scale it.</p>
          <Link to="/recipe-builder" className={`${primaryButton} mt-3`}>Write a recipe</Link>
        </div>
      )}

      {recipe && (
        <>
          <section className={`${cardClass} print:hidden`} data-testid="scaling-parameters">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="min-w-0">
                <label htmlFor="recipe-select" className="mb-1.5 block text-sm font-medium text-zinc-200">Saved recipe</label>
                <select id="recipe-select" value={recipe.id} onChange={(event) => choose(event.target.value, find(event.target.value).batch_yield)}
                  className={fieldClass} data-testid="recipe-select">
                  {recipes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </div>
              <NumberField key={recipe.id} id="servings" label="Servings you need" whole min={1} max={100000} required value={servings}
                hint={`The recipe as written makes ${recipe.batch_yield}.`} onChange={(count) => choose(recipe.id, count)} data-testid="servings-input" />
            </div>
          </section>

          {!scaled && (
            <p role="status" className="text-[#F4793B] print:hidden">
              {whole ? <>This recipe has a number that needs fixing. <Link className="underline" to={`/recipe-builder?recipe=${encodeURIComponent(recipe.id)}`}>Open it</Link></>
                : "Enter how many servings you need to see the list."}
            </p>
          )}

          {scaled && (
            <>
              <section className="print:hidden" data-testid="ingredient-matrix">
                <h2 className="font-heading text-2xl">Shopping list</h2>
                <ul className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {scaled.ingredients.map((item, index) => (
                    <li key={index} className="smoke rounded-xl p-4" data-testid="shop-card">
                      <h3 className="font-bold [overflow-wrap:anywhere]">{item.name}</h3>
                      <div className="mt-2 flex flex-wrap items-end justify-between gap-2">
                        <p className="text-xs text-zinc-400">Buy<span className="block font-mono text-2xl font-bold text-white" data-testid="buy">{formatBuy(item.buy, item.unit, { shopping: true })}</span></p>
                        <p className="text-right text-xs text-zinc-400">Cost<span className="block font-mono text-2xl font-bold text-[#F4793B]" data-testid="cost">{item.priced ? formatCost(item.cost) : "No price"}</span></p>
                      </div>
                      <p className="mt-2 text-xs text-zinc-400" data-testid="needs">Recipe needs {formatQty(item.target, item.unit, { shopping: true })}</p>
                    </li>
                  ))}
                </ul>
                <div className={`${cardClass} mt-3`}>
                  <div className="flex flex-wrap gap-x-8 gap-y-3">
                    <p className="text-xs text-zinc-400">Total batch cost<span className="block font-mono text-2xl font-bold text-white" data-testid="batch-cost">{formatCost(scaled.totalCost)}</span></p>
                    <p className="text-xs text-zinc-400">Cost per serving<span className="block font-mono text-2xl font-bold text-[#F4793B]" data-testid="batch-serving-cost">{formatCost(scaled.costPerServing)}</span></p>
                  </div>
                  <p className="mt-3 text-sm text-zinc-400">
                    Buy amounts and costs allow for {scaled.wastePercent}% waste.
                    {scaled.ingredients.some((item) => isRoundedUp(item.buy, item.unit)) && " Things sold whole are rounded up. The cost counts only what you use."}
                    {unpriced.length > 0 && ` The cost is too low: no price for ${unpriced.join(", ")}.`}
                  </p>
                  <p className="mt-2 text-sm text-zinc-400">
                    {times && `The recipe as written takes ${times}. `}Time does not grow in step with servings, so plan around your equipment and crew.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button type="button" onClick={saveBatch} disabled={isSaving || alreadySaved} className={primaryButton} data-testid="save-batch-btn">
                      {isSaving ? "Saving…" : alreadySaved ? "Saved" : "Save this batch"}
                    </button>
                    <button type="button" onClick={() => window.print()} className={secondaryButton} data-testid="print-prep-sheet-btn">
                      <Printer className="h-4 w-4" aria-hidden="true" /> Print list and method
                    </button>
                    <Link to={`/break-even?recipe=${encodeURIComponent(recipe.id)}`} className={secondaryButton}>Use this cost in Break-Even</Link>
                  </div>
                </div>
              </section>

              <section className="hidden text-black print:!mt-0 print:block" data-testid="print-sheet">
                <style>{"@media print { main h1, main h1 + p, main a { display: none !important } }"}</style>
                <h2 className="text-2xl font-bold">{recipe.name}: {scaled.targetServings} servings</h2>
                {times && <p>Takes {times} for the recipe as written ({recipe.batch_yield} servings).</p>}
                <h3 className="mt-4 text-lg font-bold">Shopping list</h3>
                <table className="w-full text-left text-sm">
                  <thead><tr className="border-b border-black"><th className="py-1">Got it</th><th>Item</th><th className="text-right">Buy</th><th className="text-right">Cost</th></tr></thead>
                  <tbody>
                    {scaled.ingredients.map((item, index) => (
                      <tr key={index} className="border-b border-gray-400">
                        <td className="py-1.5"><span className="inline-block h-3 w-3 border border-black" /></td>
                        <td className="[overflow-wrap:anywhere]">{item.name}</td>
                        <td className="text-right">{formatBuy(item.buy, item.unit, { shopping: true })}</td>
                        <td className="text-right">{item.priced ? formatCost(item.cost) : "No price"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-2 font-bold">Total {formatCost(scaled.totalCost)} ({formatCost(scaled.costPerServing)} a serving), with {scaled.wastePercent}% waste.</p>
                {unpriced.length > 0 && <p>The total is too low: no price for {unpriced.join(", ")}.</p>}
                <h3 className="mt-4 text-lg font-bold">Method</h3>
                <p className="text-sm">Step amounts, times and temperatures are as written for {recipe.batch_yield} servings.</p>
                {recipe.steps?.length ? (
                  <ol className="list-decimal pl-5 text-sm">
                    {recipe.steps.map((step) => (
                      <li key={step.id} className="mt-2 break-inside-avoid">
                        <strong>{step.title || "Step"}</strong>{[step.time, step.temp].filter(Boolean).map((part) => `, ${part}`).join("")}
                        <p className="whitespace-pre-wrap">{step.content}</p>
                      </li>
                    ))}
                  </ol>
                ) : <p>No steps written yet.</p>}
              </section>
            </>
          )}
        </>
      )}

      {ready && batches.length > 0 && (
        <section className={`${cardClass} print:hidden`} data-testid="saved-batches">
          <h2 className="font-heading text-2xl">Saved batches</h2>
          <p className="mt-1 text-sm text-zinc-400">Costs are from the day you saved. Opening a batch works it out again with the recipe as it is now. Your newest {KEPT_BATCHES} are kept.</p>
          <ul className="mt-3 divide-y divide-white/10">
            {batches.map((batch) => {
              const match = recipes.find((item) => sameName(item.name, batch.recipe_name));
              return (
                <li key={batch.id} className="flex flex-wrap items-center justify-between gap-2 py-3" data-testid="batch">
                  <div className="min-w-0">
                    <p className="break-words font-bold">{batch.recipe_name}</p>
                    <p className="text-sm text-zinc-400">{batch.target_servings} servings · {formatCost(batch.total_batch_cost)} · {new Date(savedOn(batch)).toLocaleDateString("en-US")}</p>
                    {!match && <p className="text-xs text-zinc-400">That recipe is no longer saved.</p>}
                  </div>
                  <div className="flex gap-2">
                    {match && (
                      <button type="button" className={secondaryButton} onClick={() => { choose(match.id, batch.target_servings); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Open</button>
                    )}
                    <button type="button" className={`${secondaryButton} !w-11 !px-0`} aria-label={`Delete ${batch.recipe_name}, ${batch.target_servings} servings`} onClick={() => deleteBatch(batch)}>
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </PageShell>
  );
};

export default ScalingPrepCalculator;
