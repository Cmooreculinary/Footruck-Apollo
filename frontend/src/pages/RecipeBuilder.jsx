import React, { useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { Truck, Download, Save, Layers, Plus, Clock, Thermometer, Loader2, Trash2, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import SEO from "@/components/SEO";
import { apiClient } from "@/lib/api";
import { DEFAULT_WASTE_PERCENT, costRecipe, lineTotal, newestRecipes, nextId } from "@/lib/recipeMath.mjs";
import { SkeletonForm, SkeletonTable } from "@/components/ui/skeleton-loader";

const initialIngredients = [
  { id: 1, name: "Prime Beef Brisket", sku: "#0422", qty: "5.50", unit: "kg", unitCost: 18.50 },
  { id: 2, name: "Oak Wood Chunks", sku: "#9812", qty: "2.00", unit: "bags", unitCost: 4.25 },
  { id: 3, name: "House Rub Blend", sku: "#5521", qty: "150.00", unit: "g", unitCost: 0.02 },
  { id: 4, name: "Pickled Red Onions", sku: "#1029", qty: "500.00", unit: "g", unitCost: 0.01 },
];

const initialSteps = [
  {
    id: 1,
    title: "Surface Preparation & Rub",
    time: "20m",
    temp: "41°F or colder",
    content: "Trim excess fat to 1/4 inch thickness. Apply a thin binder of yellow mustard. Season aggressively with the House Rub Blend, ensuring all surfaces including edges are covered. Let rest for at least 30 mins at room temp."
  },
  {
    id: 2,
    title: "Pit Management & Smoke",
    time: "6h",
    temp: "225°F",
    content: "Establish a clean-burning oak fire. Place brisket fat-side up toward the heat source. Maintain steady temperature between 225°F and 250°F. Spritz with apple cider vinegar every 60 mins after the first 3 hours."
  },
  {
    id: 3,
    title: "The Stall & Wrap",
    time: "4h",
    temp: "165°F",
    content: "Once bark is set and internal temp hits 165°F, wrap tightly in peach butcher paper. Return to pit until internal temp reaches 203°F and probe tender."
  },
];

const inputClass = "w-full min-w-0 bg-black/40 border border-border-col rounded px-2 py-1.5 text-sm text-slate-200 focus:outline-none focus:border-primary";
const smallLabel = "block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1";

const RecipeBuilder = () => {
  const [recipeName, setRecipeName] = useState("Smoked Brisket Tacos");
  const [ingredients, setIngredients] = useState(initialIngredients);
  const [steps, setSteps] = useState(initialSteps);
  const [activeStep, setActiveStep] = useState(1);
  const [prepTime, setPrepTime] = useState(45);
  const [cookTime, setCookTime] = useState(720);
  const [batchYield, setBatchYield] = useState(24);
  const [wastePercent, setWastePercent] = useState(DEFAULT_WASTE_PERCENT);
  const [library, setLibrary] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [errors, setErrors] = useState({});
  const [opened, setOpened] = useState(0);
  // The recipe as it was last opened or saved, to tell whether there are changes to lose.
  const savedCopy = useRef("");

  // Load saved recipe on mount
  useEffect(() => {
    const loadSavedRecipe = async () => {
      try {
        const saved = newestRecipes(await apiClient.getRecipes());
        setLibrary(saved);
        if (saved.length) {
          openRecipe(saved[0]);
          toast.success("Recipe loaded", { description: "Your saved recipe has been restored." });
        }
      } catch (error) {
        if (error.status !== 401) toast.error("Saved recipes not loaded", { description: error.message });
      } finally {
        setIsLoading(false);
      }
    };
    loadSavedRecipe();
  }, []);

  const openRecipe = (recipe) => {
    setSelectedId(recipe.id);
    setRecipeName(recipe.name);
    setIngredients(recipe.ingredients || []);
    setSteps(recipe.steps || []);
    setPrepTime(recipe.prep_time);
    setCookTime(recipe.cook_time);
    setBatchYield(recipe.batch_yield);
    setWastePercent(recipe.waste_percent ?? DEFAULT_WASTE_PERCENT);
    setActiveStep(recipe.steps?.[0]?.id ?? null);
    setErrors({});
    setOpened((count) => count + 1);
  };

  const startNewRecipe = () => {
    openRecipe({ id: "", name: "", ingredients: [], steps: [], prep_time: 0, cook_time: 0, batch_yield: "" });
  };

  // Form validation
  const validateForm = () => {
    const newErrors = {};
    if (!recipeName.trim()) {
      newErrors.recipeName = "Recipe name is required";
    }
    if (ingredients.length === 0) {
      newErrors.ingredients = "Add at least one ingredient";
    }
    if (steps.length === 0) {
      newErrors.steps = "Add at least one step";
    }
    if (!(parseInt(batchYield) >= 1)) {
      newErrors.batchYield = "Enter how many servings one batch makes";
    }
    // Validate each ingredient
    ingredients.forEach((ing, idx) => {
      if (!String(ing.name || "").trim()) {
        newErrors[`ingredient_${idx}`] = "Ingredient name required";
      }
      if (!(parseFloat(ing.qty) > 0)) {
        newErrors[`ingredient_qty_${idx}`] = "Quantity must be positive";
      }
    });
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const cost = costRecipe({ ingredients, batchYield, wastePercent });
  const unpriced = ingredients.filter((item) => !(parseFloat(item.unitCost) > 0)).length;
  const recipeData = () => ({
    name: recipeName.trim(),
    prep_time: parseInt(prepTime) || 0,
    cook_time: parseInt(cookTime) || 0,
    batch_yield: parseInt(batchYield) || 0,
    waste_percent: parseFloat(wastePercent) || 0,
    cost_per_serving: Number((cost.costPerServing ?? 0).toFixed(4)),
    ingredients: ingredients.map((item) => ({ ...item, unitCost: parseFloat(item.unitCost) || 0, total: lineTotal(item) })),
    steps,
  });

  useEffect(() => {
    savedCopy.current = JSON.stringify(recipeData());
  // Only when another recipe is opened, not on every change.
  }, [opened]);

  const mayLeave = () => (
    savedCopy.current === JSON.stringify(recipeData())
    || window.confirm("This recipe has changes you have not saved. Leave them behind?")
  );

  const handleDeleteRecipe = async () => {
    if (!window.confirm(`Delete ${library.find((item) => item.id === selectedId).name}? This cannot be undone.`)) return;
    setIsSaving(true);
    try {
      await apiClient.deleteRecipe(selectedId);
      const rest = library.filter((item) => item.id !== selectedId);
      setLibrary(rest);
      if (rest.length) openRecipe(rest[0]);
      else startNewRecipe();
      toast.success("Recipe deleted");
    } catch (error) {
      toast.error("Failed to delete", { description: error.message });
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveRecipe = async () => {
    if (!validateForm()) {
      toast.error("Please fix errors", { description: "Check the highlighted fields." });
      return;
    }
    setIsSaving(true);
    try {
      const sent = recipeData();
      const saved = await apiClient.saveRecipe(sent);
      savedCopy.current = JSON.stringify(sent);
      setLibrary((current) => newestRecipes([saved, ...current]));
      setSelectedId(saved.id);
      toast.success("Recipe saved!", { description: "Your recipe has been saved to your library." });
      setErrors({});
    } catch (error) {
      toast.error("Failed to save", { description: error.message });
    } finally {
      setIsSaving(false);
    }
  };

  const handleExportPDF = async () => {
    setIsExporting(true);
    try {
      const { exportRecipeToPDF } = await import("@/lib/pdfExport");
      await exportRecipeToPDF(recipeData());
      toast.success("PDF exported!", { description: "Your recipe PDF has been downloaded." });
    } catch (error) {
      toast.error("Export failed", { description: error.message });
    } finally {
      setIsExporting(false);
    }
  };

  const handleAddIngredient = () => {
    setIngredients([...ingredients, { id: nextId(ingredients), name: "", qty: "", unit: "kg", unitCost: "" }]);
  };

  const updateIngredient = (id, field, value) => {
    setIngredients(ingredients.map((item) => item.id === id ? { ...item, [field]: value } : item));
  };

  const handleAddStep = () => {
    const newId = nextId(steps);
    setSteps([...steps, {
      id: newId,
      title: "New Step",
      time: "",
      temp: "",
      content: "",
    }]);
    setActiveStep(newId);
    toast.success("Step added");
  };

  const updateStep = (stepId, field, value) => {
    setSteps(steps.map(s => s.id === stepId ? { ...s, [field]: value } : s));
  };

  return (
    <div className="bg-transparent font-display text-slate-100 min-h-screen">
      <h1 className="sr-only">Recipe Builder</h1>
      <SEO 
        title="Recipe Builder"
        description="Build and cost your food truck recipes with industrial precision. Ingredient costing, cooking methods, batch yields, and cost per serving."
        url="/recipe-builder"
      />
      <div className="flex min-h-screen lg:h-screen flex-col lg:overflow-hidden">
        {/* Top Nav */}
        <header className="flex flex-wrap items-center justify-between gap-4 px-4 lg:px-8 py-4 smoke-bar border-b border-white/10 shrink-0">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <div className="flex items-center gap-2">
              <Truck className="w-6 h-6 text-primary" />
              <h2 className="font-bold text-white uppercase tracking-wide">Foodtruck Apollo</h2>
            </div>
            <nav className="flex items-center gap-6 text-sm">
              <Link to="/dashboard" className="text-slate-400 hover:text-slate-200">Dashboard</Link>
              <span className="text-primary font-bold border-b-2 border-primary pb-1">Recipe Builder</span>
              <Link to="/scaling-prep" className="text-slate-400 hover:text-slate-200">Scaling</Link>
              <Link to="/break-even" className="text-slate-400 hover:text-slate-200">Break-Even</Link>
            </nav>
          </div>
          <div className="flex items-center gap-3">
            {library.length > 0 && (
              <select
                aria-label="Open a saved recipe"
                className="max-w-48 bg-black/40 border border-border-col rounded-lg px-3 py-2 text-sm text-slate-300 focus:outline-none focus:border-primary"
                value={selectedId}
                onChange={(e) => {
                  const recipe = library.find((item) => item.id === e.target.value);
                  if (recipe && mayLeave()) openRecipe(recipe);
                }}
                data-testid="recipe-library"
              >
                {!selectedId && <option value="">Unsaved recipe</option>}
                {library.map((recipe) => <option key={recipe.id} value={recipe.id}>{recipe.name}</option>)}
              </select>
            )}
            <button
              type="button"
              onClick={() => { if (mayLeave()) startNewRecipe(); }}
              className="flex items-center gap-2 px-3 py-2 border border-border-col rounded-lg text-sm hover:text-white"
              data-testid="new-recipe-btn"
            >
              <Plus className="w-4 h-4" /> New
            </button>
            {selectedId && (
              <button
                type="button" onClick={handleDeleteRecipe} disabled={isSaving} aria-label="Delete this recipe" title="Delete this recipe"
                className="flex items-center px-3 py-2 border border-border-col rounded-lg text-slate-400 hover:text-red-400 disabled:opacity-50" data-testid="delete-recipe-btn"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </header>

        {/* Loading State */}
        {isLoading ? (
          <div className="flex-1 p-8 space-y-6">
            <div className="flex items-center gap-4 mb-8">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
              <span className="text-slate-400">Loading your recipe...</span>
            </div>
            <SkeletonForm fields={3} />
            <SkeletonTable rows={4} cols={5} />
          </div>
        ) : (
          <>
        {/* Recipe Header Bar */}
        <div className="px-4 lg:px-8 py-5 smoke-bar border-b border-white/10 shrink-0">
          <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1">{selectedId ? "Saved recipe" : library.length ? "New recipe" : "Example recipe: change anything, then save it as your own"}</p>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2 min-w-0">
              <input
                type="text"
                aria-label="Recipe name"
                value={recipeName}
                onChange={(e) => {
                  setRecipeName(e.target.value);
                  if (errors.recipeName) setErrors(prev => ({ ...prev, recipeName: null }));
                }}
                className={`w-full min-w-0 font-header text-2xl lg:text-3xl font-bold uppercase tracking-tight bg-transparent border-b-2 outline-none text-white ${errors.recipeName ? 'border-red-500' : 'border-transparent focus:border-primary'}`}
                placeholder="Enter recipe name..."
              />
              <span className="text-primary">.</span>
              {errors.recipeName && (
                <span className="text-red-500 text-xs flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" />
                  {errors.recipeName}
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-3">
              <button 
                onClick={handleExportPDF}
                disabled={isExporting}
                className="flex items-center gap-2 px-4 py-2.5 border border-border-col rounded-lg text-sm font-semibold hover:bg-surface transition-colors disabled:opacity-50"
              >
                {isExporting ? <Loader2 className="w-5 h-5 animate-spin" /> : <Download className="w-5 h-5" />}
                {isExporting ? "Exporting..." : "Export PDF"}
              </button>
              <button 
                onClick={handleSaveRecipe}
                disabled={isSaving}
                className="flex items-center gap-2 px-4 py-2.5 bg-primary rounded-lg text-sm font-bold text-[#0D0D0D] hover:bg-primary/90 disabled:opacity-50" 
                data-testid="save-recipe-btn"
              >
                {isSaving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
                {isSaving ? "Saving..." : "Save Recipe"}
              </button>
            </div>
          </div>
          {/* Stats Bar */}
          <div className="grid grid-cols-2 lg:grid-cols-5 mt-5 gap-px border border-border-col bg-border-col rounded-xl overflow-hidden" data-testid="recipe-stats">
            {[
              ["Prep time (minutes)", prepTime, setPrepTime, 0, "prep-time-input"],
              ["Cook time (minutes)", cookTime, setCookTime, 0, "cook-time-input"],
              ["Servings per batch", batchYield, setBatchYield, 1, "yield-input"],
              ["Waste (%)", wastePercent, setWastePercent, 0, "waste-input"],
            ].map(([label, value, setValue, min, testId]) => (
              <label key={testId} className="px-4 py-3 bg-[#1a232d]">
                <span className={smallLabel}>{label}</span>
                <input
                  type="number" min={min} max={testId === "waste-input" ? 100 : undefined} value={value} data-testid={testId}
                  onChange={(e) => setValue(e.target.value)}
                  className="w-full bg-transparent text-2xl font-header font-bold text-white border-b border-border-col focus:border-primary outline-none"
                />
              </label>
            ))}
            <div className="px-4 py-3 bg-[#1a232d] col-span-2 lg:col-span-1">
              <p className={smallLabel}>Cost per serving</p>
              <p className="text-2xl font-header font-bold text-primary" data-testid="cost-per-serving">{cost.costPerServing === null ? "Add servings" : `$${cost.costPerServing.toFixed(2)}`}</p>
            </div>
          </div>
          {errors.batchYield && <p role="alert" className="text-red-400 text-xs mt-2">{errors.batchYield}</p>}
          {errors.ingredients && <p role="alert" className="text-red-400 text-xs mt-2">{errors.ingredients}</p>}
          {errors.steps && <p role="alert" className="text-red-400 text-xs mt-2">{errors.steps}</p>}
          {unpriced > 0 && <p className="text-primary text-xs mt-2">{unpriced} ingredient{unpriced === 1 ? " has" : "s have"} no price, so the real cost is higher.</p>}
        </div>

        {/* Main Two-Column */}
        <div className="flex flex-col lg:flex-row flex-1 lg:overflow-hidden">
          {/* Left: Ingredients */}
          <aside className="w-full lg:w-96 smoke-bar border-r border-white/10 flex flex-col shrink-0 overflow-y-auto">
            <div className="p-5 border-b border-border-col flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers className="w-5 h-5 text-primary" />
                <h2 className="font-bold uppercase tracking-wide">Ingredients</h2>
              </div>
              <button 
                onClick={handleAddIngredient}
                aria-label="Add ingredient"
                className="size-9 rounded-full bg-primary flex items-center justify-center hover:bg-primary/90" 
                data-testid="add-ingredient-btn"
              >
                <Plus className="w-4 h-4 text-[#0D0D0D]" />
              </button>
            </div>
            <div className="p-4 space-y-3 flex-1" data-testid="ingredients-list">
              {ingredients.map((item, index) => (
                <div key={item.id} className="smoke-well rounded-xl p-4">
                  <div className="flex items-center gap-2 mb-3">
                    <input
                      aria-label={`Ingredient ${index + 1} name`} placeholder="Ingredient name" value={item.name}
                      onChange={(e) => updateIngredient(item.id, "name", e.target.value)}
                      className={`${inputClass} font-bold ${errors[`ingredient_${index}`] ? "border-red-500" : ""}`}
                    />
                    <button type="button" aria-label={`Remove ${item.name || `ingredient ${index + 1}`}`} className="p-2 text-slate-400 hover:text-red-400"
                      onClick={() => setIngredients(ingredients.filter((row) => row.id !== item.id))}>
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-2 items-end">
                    <label><span className={smallLabel}>Qty</span>
                      <input type="number" min="0" step="any" value={item.qty} onChange={(e) => updateIngredient(item.id, "qty", e.target.value)}
                        className={`${inputClass} ${errors[`ingredient_qty_${index}`] ? "border-red-500" : ""}`} />
                    </label>
                    <label><span className={smallLabel}>Unit</span>
                      <input value={item.unit} onChange={(e) => updateIngredient(item.id, "unit", e.target.value)} className={inputClass} />
                    </label>
                    <label><span className={smallLabel}>$ / unit</span>
                      <input type="number" min="0" step="any" value={item.unitCost} onChange={(e) => updateIngredient(item.id, "unitCost", e.target.value)} className={inputClass} />
                    </label>
                    <div><p className={smallLabel}>Total</p><p className="text-primary font-bold text-sm py-1.5">${lineTotal(item).toFixed(2)}</p></div>
                  </div>
                </div>
              ))}
            </div>
            <div className="p-5 border-t border-border-col bg-black/20">
              <div className="flex justify-between text-sm mb-2">
                <span className="text-slate-400 font-medium">Ingredient Subtotal</span>
                <span className="text-white font-bold">${cost.subtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-slate-400 font-medium">Waste ({wastePercent || 0}%)</span>
                <span className="text-primary font-bold">${cost.waste.toFixed(2)}</span>
              </div>
            </div>
          </aside>

          {/* Right: Cooking Method */}
          <main className="flex-1 lg:overflow-y-auto p-4 lg:p-8">
            <div className="flex items-center justify-between mb-6">
              <h2 className="font-header text-2xl font-bold uppercase tracking-wide">Cooking Method</h2>
              <button 
                onClick={handleAddStep}
                className="flex items-center gap-2 px-4 py-2 bg-primary rounded-lg text-sm font-bold text-[#0D0D0D] hover:bg-primary/90" 
                data-testid="add-step-btn"
              >
                <Plus className="w-5 h-5" /> Add Step
              </button>
            </div>
            <div className="space-y-4" data-testid="cooking-steps">
              {steps.map((step, index) => (
                <div 
                  key={step.id} 
                  className={`smoke rounded-xl overflow-hidden cursor-pointer ${activeStep === step.id ? 'border-l-4 border-l-primary' : ''}`}
                  onClick={() => setActiveStep(step.id)}
                >
                  <div className="flex items-center justify-between px-6 py-4 border-b border-border-col">
                    <div className="flex items-center gap-4">
                      <span className={`size-9 rounded-lg flex items-center justify-center font-header font-bold text-lg ${
                        activeStep === step.id 
                          ? 'bg-primary text-[#0D0D0D]' 
                          : 'bg-surface border border-border-col text-slate-400'
                      }`}>
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <h3 className={`font-header font-bold uppercase tracking-wide ${activeStep === step.id ? 'text-primary' : 'text-sm'}`}>{step.title || "Untitled step"}</h3>
                    </div>
                    <div className="flex items-center gap-4 text-xs text-slate-500">
                      <span className="flex items-center gap-1"><Clock className="w-4 h-4" /> {step.time}</span>
                      <span className="flex items-center gap-1"><Thermometer className="w-4 h-4" /> {step.temp}</span>
                    </div>
                  </div>
                  <div className="p-6">
                    {activeStep === step.id ? (
                      <>
                      <div className="grid grid-cols-1 sm:grid-cols-[2fr_1fr_1fr_auto] gap-3 mb-3 items-end">
                        <label><span className={smallLabel}>Step</span><input className={inputClass} value={step.title} onChange={(e) => updateStep(step.id, "title", e.target.value)} /></label>
                        <label><span className={smallLabel}>Time</span><input className={inputClass} value={step.time} onChange={(e) => updateStep(step.id, "time", e.target.value)} /></label>
                        <label><span className={smallLabel}>Temperature</span><input className={inputClass} value={step.temp} onChange={(e) => updateStep(step.id, "temp", e.target.value)} /></label>
                        <button type="button" aria-label={`Remove step ${index + 1}`} className="p-2 text-slate-400 hover:text-red-400" onClick={(e) => { e.stopPropagation(); setSteps(steps.filter((s) => s.id !== step.id)); }}>
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                      <textarea 
                        aria-label={`Instructions for step ${index + 1}`}
                        className="w-full bg-black/40 border border-border-col rounded-lg p-4 text-slate-300 text-sm leading-relaxed focus:outline-none focus:border-primary resize-none h-24"
                        value={step.content}
                        onChange={(e) => updateStep(step.id, "content", e.target.value)}
                      />
                      </>
                    ) : (
                      <p className="text-slate-400 text-sm leading-relaxed">{step.content}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </main>
        </div>
          </>
        )}
      </div>
    </div>
  );
};

export default RecipeBuilder;
