import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { X, BookOpen, Calculator, Printer, Clock, SlidersHorizontal, Info, BarChart2, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import SEO from "@/components/SEO";
import { useAuth } from "@/contexts/AuthContext";
import { apiClient } from "@/lib/api";
import { formatDollars } from "@/lib/breakEven.mjs";
import { formatMinutes, formatQty, newestRecipes, scaleRecipe } from "@/lib/recipeMath.mjs";

// The server keeps this many, and stores showroom builds in the same place under this name.
const KEPT_BATCHES = 20;
const EQUIPMENT_BUILD = "Equipment Build";
const sameName = (first, second) => first.trim().toLowerCase() === second.trim().toLowerCase();

const ScalingPrepCalculator = () => {
  const { loading: checkingSession, user } = useAuth();
  const [recipes, setRecipes] = useState([]);
  const [batches, setBatches] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [targetServings, setTargetServings] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (checkingSession) return undefined;
    if (!user) {
      setRecipes([]);
      setBatches([]);
      setIsLoading(false);
      return undefined;
    }
    let current = true;
    setIsLoading(true);
    Promise.all([apiClient.getRecipes(), apiClient.getScaledBatches()])
      .then(([saved, savedBatches]) => {
        if (!current) return;
        setBatches(savedBatches.filter((batch) => batch.recipe_name !== EQUIPMENT_BUILD));
        const library = newestRecipes(saved);
        setRecipes(library);
        setSelectedId(library[0]?.id || "");
        setTargetServings(library[0]?.batch_yield || "");
        setLoadError("");
      })
      .catch((error) => { if (current) setLoadError(error.message); })
      .finally(() => { if (current) setIsLoading(false); });
    return () => { current = false; };
  }, [checkingSession, user]);

  const recipe = recipes.find((item) => item.id === selectedId);
  const scaled = scaleRecipe(recipe, targetServings);
  const unpriced = scaled?.ingredients.filter((item) => !item.priced).map((item) => item.name) || [];

  const handleSelectRecipe = (id) => {
    setSelectedId(id);
    setTargetServings(recipes.find((item) => item.id === id)?.batch_yield || "");
  };

  const openBatch = (batch) => {
    setSelectedId(recipes.find((item) => sameName(item.name, batch.recipe_name)).id);
    setTargetServings(batch.target_servings);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSaveBatch = async () => {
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
      toast.success("Batch saved", { description: `${recipe.name} for ${scaled.targetServings} servings.` });
    } catch (error) {
      toast.error("Failed to save", { description: error.message });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="bg-transparent font-display text-slate-100 min-h-screen print:bg-white print:text-black">
      <SEO 
        title="Scaling & Prep Calculator"
        description="Scale your saved recipes to any number of servings. See ingredient quantities, how much to buy, and cost per serving."
        url="/scaling-prep"
      />
      <div className="flex min-h-screen">
        {/* Sidebar */}
        <aside className="hidden lg:flex w-52 smoke-bar border-r border-white/10 flex-col shrink-0 print:hidden">
          <div className="p-5 border-b border-border-col flex items-center gap-3">
            <X className="w-6 h-6 text-primary" />
            <h2 className="text-white font-header text-lg font-bold uppercase tracking-wide">Menu &amp; Recipes</h2>
          </div>
          <div className="p-4">
            <p className="text-[9px] text-slate-500 uppercase tracking-widest font-bold mb-3 px-2">Kitchen Ops</p>
            <nav className="space-y-1">
              <Link to="/recipe-builder" className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-slate-400 hover:text-slate-200 text-sm">
                <BookOpen className="w-5 h-5" /> Recipe Builder
              </Link>
              <span className="flex items-center gap-3 px-3 py-2.5 rounded-lg bg-primary/20 text-[#F4793B] font-semibold text-sm">
                <Calculator className="w-5 h-5" /> Prep Calculator
              </span>
            </nav>
          </div>
        </aside>

        {/* Main */}
        <div className="flex-1 min-w-0 flex flex-col">
          <header className="px-4 md:px-8 py-4 smoke-bar border-b border-white/10 print:hidden">
            <nav className="flex items-center gap-6 md:gap-8 text-sm">
              <Link to="/dashboard" className="text-slate-400 hover:text-slate-200">Dashboard</Link>
              <Link to="/recipe-builder" className="text-slate-400 hover:text-slate-200">Recipes</Link>
              <span className="text-primary font-bold border-b-2 border-primary pb-1">Scaling</span>
            </nav>
          </header>

          <main className="flex-1 p-4 md:p-8">
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 mb-8">
              <div>
                <h1 className="text-3xl md:text-4xl font-bold text-white print:text-black">Scaling & Prep Calculator</h1>
                <p className="text-slate-400 mt-1 print:hidden">Pick a saved recipe, enter the servings you need, and get the shopping quantities and cost.</p>
              </div>
              <div className="flex flex-wrap gap-3 print:hidden">
                <button 
                  onClick={() => window.print()}
                  disabled={!scaled}
                  className="flex items-center gap-2 px-4 py-2.5 border border-border-col rounded-lg text-sm font-semibold hover:bg-surface transition-colors disabled:opacity-50"
                  data-testid="print-prep-sheet-btn"
                >
                  <Printer className="w-4 h-4" /> Print Prep Sheet
                </button>
                <button 
                  onClick={handleSaveBatch}
                  disabled={!scaled || isSaving}
                  className="flex items-center gap-2 px-4 py-2.5 bg-primary rounded-lg text-sm font-bold text-[#0D0D0D] hover:bg-primary/90 disabled:opacity-50" 
                  data-testid="save-batch-btn"
                >
                  {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  {isSaving ? "Saving..." : "Save Batch"}
                </button>
              </div>
            </div>

            {isLoading && <p role="status" className="text-slate-400">Loading your recipes…</p>}
            {loadError && <p role="alert" className="text-red-400">Your recipes could not be loaded. {loadError}</p>}
            {!isLoading && !loadError && recipes.length === 0 && (
              <div className="smoke rounded-xl p-6" data-testid="no-recipes">
                <p className="font-bold mb-1">{user ? "No saved recipes yet" : "Sign in to scale your recipes"}</p>
                <p className="text-slate-400 text-sm">
                  {user
                    ? <>Save a recipe in the <Link to="/recipe-builder" className="text-primary underline">Recipe Builder</Link>, then come back to scale it.</>
                    : <><Link to="/login" className="text-primary underline">Sign in</Link> to load the recipes you have saved.</>}
                </p>
              </div>
            )}

            {recipe && (
              <>
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
                  <div className="lg:col-span-2 smoke rounded-xl p-6 print:border-0 print:bg-white print:p-0" data-testid="scaling-parameters">
                    <div className="flex items-center gap-2 mb-5 print:hidden">
                      <SlidersHorizontal className="w-5 h-5 text-primary" />
                      <h2 className="font-bold text-lg">Scaling Parameters</h2>
                    </div>
                    <p className="hidden print:block text-lg font-bold">{recipe.name}: {scaled?.targetServings} servings</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 print:hidden">
                      <label className="block">
                        <span className="block text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-2">Saved recipe</span>
                        <select 
                          value={selectedId}
                          onChange={(e) => handleSelectRecipe(e.target.value)}
                          className="w-full bg-black/40 border border-border-col rounded-lg px-3 py-3 text-slate-200 focus:outline-none focus:border-primary"
                          data-testid="recipe-select"
                        >
                          {recipes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                        </select>
                      </label>
                      <label className="block">
                        <span className="block text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-2">Target servings</span>
                        <input 
                          type="number"
                          min="1"
                          value={targetServings}
                          onChange={(e) => setTargetServings(e.target.value)}
                          className="w-full bg-black/40 border border-border-col rounded-lg px-3 py-3 text-slate-200 focus:outline-none focus:border-primary text-lg font-bold"
                          data-testid="servings-input"
                        />
                      </label>
                    </div>
                  </div>
                  <div className="smoke rounded-xl p-6 print:border-0 print:bg-white print:p-0">
                    <div className="flex items-center gap-2 mb-3">
                      <Clock className="w-5 h-5 text-primary" />
                      <h2 className="font-bold">Time for the original batch</h2>
                    </div>
                    <p className="text-sm">Prep {formatMinutes(recipe.prep_time)} · Cook {formatMinutes(recipe.cook_time)}</p>
                    <p className="text-xs text-slate-400 mt-2">Time does not grow in step with servings. Plan bigger batches around your equipment and crew.</p>
                  </div>
                </div>

                {!scaled && <p role="status" className="text-primary">Enter at least 1 serving to see quantities.</p>}
                {scaled && (
                  <div className="smoke rounded-xl overflow-hidden mb-6 print:border-black print:bg-white" data-testid="ingredient-matrix">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-4 md:px-6 py-4 border-b border-border-col">
                      <h2 className="font-bold uppercase tracking-wide text-sm flex items-center gap-2">
                        <BarChart2 className="w-5 h-5 text-primary" /> Ingredients
                      </h2>
                      <p className="text-xs text-slate-400">Base: {scaled.baseServings} servings · Target: {scaled.targetServings} servings</p>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead className="bg-black/40 print:bg-white">
                          <tr className="text-[10px] uppercase tracking-widest text-slate-400">
                            <th className="text-left px-4 md:px-6 py-3 font-bold">Ingredient</th>
                            <th className="px-3 py-3 font-bold text-right">Original</th>
                            <th className="px-3 py-3 font-bold text-right text-primary">Recipe needs</th>
                            <th className="px-3 py-3 font-bold text-right">Buy with waste</th>
                            <th className="px-4 md:px-6 py-3 font-bold text-right">Cost</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border-col/50">
                          {scaled.ingredients.map((item, index) => (
                            <tr key={index}>
                              <td className="px-4 md:px-6 py-4 font-bold text-slate-200 print:text-black">{item.name}</td>
                              <td className="px-3 py-4 text-slate-400 text-right whitespace-nowrap">{formatQty(item.original)} {item.unit}</td>
                              <td className="px-3 py-4 text-primary font-bold text-right whitespace-nowrap">{formatQty(item.target)} {item.unit}</td>
                              <td className="px-3 py-4 text-slate-200 text-right whitespace-nowrap print:text-black">{formatQty(item.buy)} {item.unit}</td>
                              <td className="px-4 md:px-6 py-4 text-slate-400 text-right">{item.priced ? formatDollars(item.cost) : "No price"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 px-4 md:px-6 py-4 border-t border-border-col bg-black/40 print:bg-white">
                      <p className="text-xs text-slate-400 flex items-start gap-2">
                        <Info className="w-4 h-4 shrink-0" />
                        <span>
                          Every quantity is multiplied by {formatQty(scaled.factor)}. Cost includes {formatQty(scaled.wastePercent)}% waste.
                          {unpriced.length > 0 && ` Cost is too low: no price entered for ${unpriced.join(", ")}.`}
                        </span>
                      </p>
                      <div className="flex gap-8 md:text-right">
                        <div>
                          <p className="text-[10px] text-slate-400 uppercase font-bold tracking-widest">Total Batch Cost</p>
                          <p className="text-xl font-header font-bold text-white print:text-black" data-testid="batch-cost">{formatDollars(scaled.totalCost)}</p>
                        </div>
                        <div>
                          <p className="text-[10px] text-slate-400 uppercase font-bold tracking-widest">Cost Per Serving</p>
                          <p className="text-xl font-header font-bold text-primary">{formatDollars(scaled.costPerServing)}</p>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}

            {batches.length > 0 && (
              <section className="smoke rounded-xl p-6 print:hidden" data-testid="saved-batches">
                <h2 className="font-bold text-lg">Saved batches</h2>
                <p className="text-xs text-slate-400 mt-1">Costs are from the day you saved. Opening a batch works it out again with the recipe as it is now. Your newest {KEPT_BATCHES} are kept.</p>
                <ul className="mt-4 divide-y divide-border-col/50">
                  {batches.map((batch) => (
                    <li key={batch.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div>
                        <p className="font-bold">{batch.recipe_name}</p>
                        <p className="text-sm text-slate-400">{batch.target_servings} servings · {formatDollars(batch.total_batch_cost)} · {new Date(batch.created_at).toLocaleDateString()}</p>
                      </div>
                      {recipes.some((item) => sameName(item.name, batch.recipe_name))
                        ? <button type="button" onClick={() => openBatch(batch)} className="px-4 py-2 border border-border-col rounded-lg text-sm font-semibold hover:bg-surface">Open</button>
                        : <span className="text-xs text-slate-400">Recipe deleted</span>}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </main>

          <footer className="smoke-bar border-t border-white/10 px-4 md:px-8 py-3 text-xs text-slate-500 print:hidden">
            © {new Date().getFullYear()} Foodtruck Apollo
          </footer>
        </div>
      </div>
    </div>
  );
};

export default ScalingPrepCalculator;
