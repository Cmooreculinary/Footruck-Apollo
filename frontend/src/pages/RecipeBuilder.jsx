import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Copy, Download, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import PageShell, { cardClass, fieldClass, primaryButton, secondaryButton } from "@/components/PageShell";
import NumberField from "@/components/NumberField";
import ChangedElsewhere from "@/components/ChangedElsewhere";
import SaveStatus from "@/components/SaveStatus";
import Dialog from "@/components/Dialog";
import useDraft from "@/hooks/useDraft";
import useOnReturn from "@/hooks/useOnReturn";
import useSaveBar from "@/hooks/useSaveBar";
import { useAuth } from "@/contexts/AuthContext";
import { apiClient } from "@/lib/api";
import { drafts } from "@/lib/drafts.mjs";
import { pdfFailed } from "@/lib/loadProblem";
import { parseAmount, roundMoney } from "@/lib/numbers.mjs";
import { EXAMPLE_MARK } from "@/lib/planSteps.mjs";
import { notKept, notSavedToast, savedToast } from "@/lib/savedToast";
import { undoToast } from "@/lib/undoToast";
import {
  DEFAULT_WASTE_PERCENT, MAX_WASTE_PERCENT, UNITS, costRecipe, formatBuy, formatCost, formatMinutes, formatPrice,
  freeName, isRoundedUp, keepShare, lineTotal, newestRecipes, nextId, perUnit, pricePerUnit,
} from "@/lib/recipeMath.mjs";

const nameKey = (name) => String(name ?? "").trim().toLowerCase();
const emptyRow = (id) => ({ id, name: "", qty: null, unit: "lb", unitCost: null });
const BLANK = { name: "", prep_time: null, cook_time: null, batch_yield: null, waste_percent: DEFAULT_WASTE_PERCENT, ingredients: [emptyRow(1)], steps: [] };

const EXAMPLE = {
  name: "Smoked Brisket Tacos",
  prep_time: 45,
  cook_time: 600,
  batch_yield: 24,
  waste_percent: DEFAULT_WASTE_PERCENT,
  ingredients: [
    { id: 1, name: "Beef brisket", qty: 6, unit: "lb", unitCost: 5.5 },
    { id: 2, name: "Corn tortillas", qty: 48, unit: "each", unitCost: 0.1 },
    { id: 3, name: "House rub", qty: 5, unit: "oz", unitCost: 0.5 },
    { id: 4, name: "Pickled red onions", qty: 1, unit: "lb", unitCost: 3 },
    { id: 5, name: "Oak wood chunks", qty: 2, unit: "bag", unitCost: 8 },
  ],
  steps: [
    { id: 1, title: "Trim and rub", time: "20 min", temp: "41°F or colder", content: "Trim the fat to 1/4 inch. Brush on a thin coat of yellow mustard and cover every side with the house rub. Rest the meat in the refrigerator for at least 30 minutes." },
    { id: 2, title: "Smoke", time: "6 h", temp: "225°F", content: "Build a clean oak fire. Put the brisket in fat side toward the heat and hold 225°F to 250°F. After 3 hours, spritz with cider vinegar every hour." },
    { id: 3, title: "Wrap and finish", time: "4 h", temp: "203°F inside", content: "When the meat reaches 165°F inside, wrap it tightly in butcher paper. Cook until it reaches 203°F inside and a probe slides in easily." },
  ],
};

// A box holds a number, null when empty, or what was typed when it cannot be used ("?" if not a number at all).
const typed = (number, { text, error }) => (error ? (/^-?\d+(\.\d*[1-9])?$/.test(text) ? text : "?") : number);
const stored = (value) => {
  if (value === null || value === undefined || value === "") return null;
  return Number.isFinite(Number(value)) ? Number(value) : "?";
};
const RULES = {
  qty: { min: 0 }, unitCost: { min: 0 }, prep_time: { min: 0, max: 100000, whole: true }, cook_time: { min: 0, max: 100000, whole: true },
  batch_yield: { min: 1, max: 100000, whole: true }, waste_percent: { min: 0, max: MAX_WASTE_PERCENT },
};
const problem = (field, value) => {
  if (value === "?") return "Type this number again, like 4.50.";
  return value === null ? null : parseAmount(String(value), RULES[field]).error;
};

const toForm = (record) => ({
  name: record.name || "",
  prep_time: stored(record.prep_time) || null,
  cook_time: stored(record.cook_time) || null,
  batch_yield: stored(record.batch_yield),
  waste_percent: stored(record.waste_percent ?? DEFAULT_WASTE_PERCENT),
  ingredients: (record.ingredients || []).map((item, index) => ({
    id: item.id ?? index + 1,
    name: item.name || "",
    qty: stored(item.qty),
    unit: item.unit ?? "",
    unitCost: stored(item.unitCost),
    ...(item.pack && { pack: item.pack }),
  })),
  steps: record.steps || [],
});

/** What stops a save, in the order the boxes are on screen. */
const findErrors = (form) => {
  const errors = {};
  const add = (id, message) => { if (message) errors[id] = message; };
  add("recipe-name", !form.name.trim() && "Give the recipe a name.");
  add("batch_yield", form.batch_yield === null ? "Enter how many servings one batch makes." : problem("batch_yield", form.batch_yield));
  for (const field of ["waste_percent", "prep_time", "cook_time"]) add(field, problem(field, form[field]));
  for (const item of form.ingredients) {
    add(`ing-${item.id}-name`, !item.name.trim() && "Name this ingredient, or remove it.");
    add(`ing-${item.id}-qty`, item.qty === null ? "Enter how much you use." : problem("qty", item.qty) || (Number(item.qty) === 0 && "Use more than 0."));
    add(`ing-${item.id}-price`, problem("unitCost", item.unitCost));
  }
  add("add-ingredient", !form.ingredients.length && "Add at least one ingredient.");
  return errors;
};

const Problem = ({ id, children }) => (children ? <p id={id} role="alert" className="mt-1 text-sm text-red-300">{children}</p> : null);

const UnitSelect = ({ id, label, value, onChange }) => (
  <div className="min-w-0">
    <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-zinc-200">{label}</label>
    <select id={id} value={value} onChange={(event) => onChange(event.target.value)} className={fieldClass}>
      {!UNITS.includes(value) && <option value={value}>{value || "Pick one"}</option>}
      {UNITS.map((unit) => <option key={unit} value={unit}>{unit}</option>)}
    </select>
  </div>
);

// A price that came from a case follows when the unit changes: $2 per lb is $0.13 per oz.
const repriced = ({ pack, unit: before, unitCost }, unit) => {
  const priceIn = (each) => pricePerUnit({ paid: pack?.paid, size: pack?.size, packUnit: pack?.unit, unit: each });
  const next = priceIn(unit);
  return next !== null && unitCost === priceIn(before) ? { unitCost: next } : {};
};

/** "I paid $45 for 40 lb" fills in the price for one of the recipe's unit. */
const CaseHelper = ({ item, onChange }) => {
  // It opens below the button, where the Save bar could be covering it.
  const box = useRef(null);
  useEffect(() => { box.current.scrollIntoView({ block: "nearest" }); }, []);
  const pack = item.pack || { paid: null, size: null, unit: item.unit };
  const price = pricePerUnit({ paid: pack.paid, size: pack.size, packUnit: pack.unit, unit: item.unit });
  const set = (changes) => {
    const next = { ...pack, ...changes };
    const filled = pricePerUnit({ paid: next.paid, size: next.size, packUnit: next.unit, unit: item.unit });
    onChange({ pack: next, ...(filled !== null && { unitCost: filled }) });
  };
  const id = `ing-${item.id}-pack`;
  const mismatch = typeof pack.paid === "number" && typeof pack.size === "number" && pack.size > 0 && price === null;
  return (
    <div ref={box} className="mt-2 rounded-lg border border-white/10 p-3">
      <div className="grid grid-cols-2 gap-2">
        <NumberField id={`${id}-paid`} label="I paid" prefix="$" min={0} value={pack.paid} onChange={(paid) => set({ paid })} />
        <NumberField id={`${id}-size`} label="for this much" min={0} value={pack.size} onChange={(size) => set({ size })} />
        <UnitSelect id={`${id}-unit`} label="counted in" value={pack.unit} onChange={(unit) => set({ unit })} />
      </div>
      <p role="status" className="mt-2 text-sm text-zinc-300">
        {mismatch && `We cannot turn ${pack.unit} into ${item.unit || "this unit"}. Count both the same way, or both by weight, or both by volume.`}
        {price !== null && `That is ${formatPrice(price)} ${perUnit(item.unit)}.`}
        {price === null && !mismatch && "Type both numbers to fill in the price."}
      </p>
      {price !== null && price !== item.unitCost && (
        <button type="button" className={`${secondaryButton} mt-2`} onClick={() => onChange({ unitCost: price })}>Use {formatPrice(price)} {perUnit(item.unit)}</button>
      )}
    </div>
  );
};

const RecipeBuilder = () => {
  const saveBar = useSaveBar();
  const { loading: checking, draftOwner } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [library, setLibrary] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  // While the server works on the recipe on screen, it stays on screen. Typing may go on.
  const busy = saving || removing;
  const [clash, setClash] = useState(null);
  const [conflict, setConflict] = useState(null);
  const [askExample, setAskExample] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [helperOpen, setHelperOpen] = useState({});
  const pointer = useDraft("recipe-open", null);

  useEffect(() => {
    if (checking) return undefined;
    let active = true;
    setLibrary(null);
    setLoadError("");
    apiClient.getRecipes()
      .then((saved) => { if (active) setLibrary(newestRecipes(saved)); })
      .catch((error) => { if (active) setLoadError(error.message); });
    return () => { active = false; };
  }, [checking, draftOwner, attempt]);

  // Back from another phone, tab or app: show what was saved there. Unsaved changes stay as they are.
  useOnReturn(() => {
    if (library && !saving) apiClient.getRecipes().then((saved) => setLibrary((now) => now && newestRecipes(saved))).catch(() => {});
  });

  // Which recipe is on screen: a saved one's id, "new", or "example".
  const openId = pointer.value ?? library?.[0]?.id ?? "example";
  const loaded = Boolean(library) && pointer.ready;
  const record = library?.find((item) => item.id === openId);
  const start = record ? toForm(record) : openId === "example" ? EXAMPLE : BLANK;
  const draft = useDraft(loaded ? `recipe:${openId}` : "recipe:loading", start, record?.created_at);
  const form = draft.value;
  const newest = useRef(draft);
  newest.current = draft;

  const open = (id) => {
    pointer.setValue(id);
    setTried(false);
    setHelperOpen({});
  };

  // A link can ask for one recipe.
  const asked = params.get("recipe");
  useEffect(() => {
    if (!asked || !loaded || busy) return;
    if (library.some((item) => item.id === asked)) open(asked);
    setParams({}, { replace: true });
  }, [asked, loaded, busy]);

  // The recipe that was open is gone and nothing unsaved is left of it.
  const gone = loaded && draft.ready && !record && openId !== "new" && openId !== "example" && !draft.dirty;
  useEffect(() => { if (gone) pointer.setValue(null); }, [gone]);

  const setForm = (changes) => draft.setValue((now) => ({ ...now, ...(typeof changes === "function" ? changes(now) : changes) }));
  const setRow = (id, changes) => setForm((now) => ({ ingredients: now.ingredients.map((item) => (item.id === id ? { ...item, ...changes } : item)) }));
  const setStep = (id, changes) => setForm((now) => ({ steps: now.steps.map((step) => (step.id === id ? { ...step, ...changes } : step)) }));

  const removeFrom = (list, entry, label) => {
    const at = form[list].indexOf(entry);
    setForm((now) => ({ [list]: now[list].filter((row) => row.id !== entry.id) }));
    undoToast(`Removed ${label}`, () => setForm((now) => ({ [list]: [...now[list].slice(0, at), entry, ...now[list].slice(at)] })));
  };

  const errors = findErrors(form);
  const shown = (id) => (tried ? errors[id] : undefined);
  const showFirstError = () => {
    setTried(true);
    const first = Object.keys(errors)[0];
    setTimeout(() => {
      const box = document.getElementById(first);
      box?.scrollIntoView({ block: "center" });
      box?.focus({ preventScroll: true });
    }, 50);
  };

  const unusable = ["batch_yield", "waste_percent"].some((field) => problem(field, form[field]))
    || form.ingredients.some((item) => problem("qty", item.qty) || problem("unitCost", item.unitCost));
  const cost = costRecipe({ ingredients: form.ingredients, batchYield: form.batch_yield, wastePercent: form.waste_percent });
  const keep = keepShare(form.waste_percent);
  const priced = form.ingredients.filter((item) => Number(item.unitCost) > 0 && Number(item.qty) > 0).length;
  const unmeasured = form.ingredients.filter((item) => item.name.trim() && Number(item.unitCost) > 0 && !(Number(item.qty) > 0)).length;
  const unpriced = form.ingredients.filter((item) => item.name.trim() && !(Number(item.unitCost) > 0)).length;
  const perServing = unusable ? "Fix the red box" : !priced ? "Add prices" : cost.costPerServing === null ? "Add servings" : formatCost(cost.costPerServing);

  const recipeData = () => ({
    name: form.name.trim(),
    prep_time: form.prep_time || 0,
    cook_time: form.cook_time || 0,
    batch_yield: form.batch_yield,
    waste_percent: form.waste_percent || 0,
    cost_per_serving: Number((cost.costPerServing ?? 0).toFixed(4)),
    ingredients: form.ingredients.map((item) => ({ ...item, name: item.name.trim(), total: lineTotal(item) })),
    steps: form.steps,
  });

  // options: replace (another recipe with this name), name (use this one instead), overwrite (a newer
  // save from another phone), rename or asNew (what to do with a saved recipe whose name was changed).
  const save = async (options = {}) => {
    const { replace = false, name, overwrite = false, rename = false, asNew = false } = options;
    if (Object.keys(errors).length) return showFirstError();
    if (record && !rename && !asNew && nameKey(form.name) !== nameKey(record.name)) return setRenaming(true);
    setRenaming(false);
    const worked = draft.saving();
    const data = { ...recipeData(), ...(name && { name }), ...(record && !asNew && { id: record.id }) };
    // A draft of a recipe this browser has not listed still knows which one it is.
    if (!record && openId !== "new" && openId !== "example") data.id = openId;
    setSaving(true);
    setClash(null);
    setConflict(null);
    try {
      const saved = await apiClient.saveRecipe(data, { replace, base: overwrite || asNew ? undefined : draft.base });
      const rest = newestRecipes(await apiClient.getRecipes().catch(() => [saved, ...library.filter((item) => item.id !== saved.id)]));
      const typed = worked(saved.created_at); // after the last wait: people go on typing meanwhile
      setLibrary(rest);
      if (saved.id !== openId) {
        // It has a place of its own now. What was typed meanwhile goes along, still unsaved. What was
        // unsaved on a recipe that this one replaced is gone with it.
        const place = `recipe:${saved.id}`;
        if (!typed) drafts.remove(draftOwner, place);
        else {
          drafts.write(draftOwner, place, { ...typed, name: typed.name === form.name ? saved.name : typed.name }, notKept, saved.created_at);
          drafts.remove(draftOwner, `recipe:${openId}`);
        }
      }
      if (typed) pointer.setValue(saved.id);
      else open(saved.id);
      savedToast({ first: !library.length, path: "/recipe-builder", navigate });
    } catch (error) {
      if (error.status === 409 && /already have a recipe/.test(error.message)) setClash({ name: data.name, options });
      else if (error.status === 412) setConflict({ savedAt: error.savedAt, options });
      else notSavedToast(error, { kept: true, path: "/recipe-builder", navigate });
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    setDeleting(false);
    setRemoving(true);
    try {
      await apiClient.deleteRecipe(record.id);
      drafts.remove(draftOwner, `recipe:${record.id}`);
      open(null);
      setLibrary((list) => list.filter((item) => item.id !== record.id));
      toast.success("Recipe deleted");
    } catch (error) {
      toast.error("Not deleted", { description: error.message });
    } finally {
      setRemoving(false);
    }
  };

  const startNew = () => {
    if (openId === "new" && draft.dirty) {
      const before = form;
      draft.clear();
      setTried(false);
      undoToast("Cleared the new recipe", () => draft.setValue(before));
    } else open("new");
  };

  // A second version of the recipe on screen, as a new one that is not saved yet.
  const copy = () => {
    const before = drafts.read(draftOwner, "recipe:new");
    drafts.write(draftOwner, "recipe:new", { ...form, name: freeName(form.name, library) });
    drafts.flush();
    open("new");
    window.scrollTo(0, 0);
    if (before) undoToast("Your unsaved new recipe was replaced by this copy", () => newest.current.setValue(before));
  };

  const exportPdf = async () => {
    if (Object.keys(errors).length) return showFirstError();
    try {
      const { saveRecipePdf } = await import("@/lib/pdf/recipePdf");
      await saveRecipePdf(recipeData());
    } catch (error) {
      pdfFailed(error);
    }
  };

  const clean = Boolean(record) && !draft.dirty;
  const staleCost = clean && record.cost_per_serving > 0 && cost.costPerServing !== null
    && Math.abs(record.cost_per_serving - cost.costPerServing) >= 0.005;
  const hasUnsavedNew = loaded && (openId === "new" || drafts.read(draftOwner, "recipe:new") !== undefined);

  // The example, typed over and not saved, must stay reachable.
  const hasUnsavedExample = loaded && drafts.read(draftOwner, "recipe:example") !== undefined;

  return (
    <PageShell path="/recipe-builder" wide intro="Write the recipe, price each ingredient, and see what a serving costs.">
      {loadError && (
        <div role="alert" className={cardClass}>
          <p className="text-red-300">Your recipes could not be loaded. {loadError}</p>
          <button type="button" className={`${secondaryButton} mt-3`} onClick={() => setAttempt((count) => count + 1)}>Try again</button>
        </div>
      )}
      {!loadError && !(loaded && draft.ready) && <p role="status" className="text-zinc-400">Loading your recipes…</p>}
      {loaded && draft.ready && (
        <div key={`${draftOwner}:${openId}`} className="space-y-4">
          <section className={cardClass}>
            <div className="flex flex-wrap items-end gap-2">
              {(library.length > 0 || openId === "new" || hasUnsavedExample) && (
                <div className="min-w-0 flex-1 basis-48">
                  <label htmlFor="recipe-library" className="mb-1.5 block text-sm font-medium text-zinc-200">Open a recipe</label>
                  <select id="recipe-library" className={fieldClass} value={openId} disabled={busy} onChange={(event) => open(event.target.value)} data-testid="recipe-library">
                    {hasUnsavedNew && <option value="new">New recipe (not saved)</option>}
                    {(openId === "example" || hasUnsavedExample) && <option value="example">{hasUnsavedExample ? "Example recipe (not saved)" : "Example recipe"}</option>}
                    {!record && openId !== "new" && openId !== "example" && <option value={openId}>{form.name || "Unsaved recipe"}</option>}
                    {library.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select>
                </div>
              )}
              <button type="button" onClick={startNew} disabled={busy} className={secondaryButton} data-testid="new-recipe-btn">
                <Plus className="h-4 w-4" aria-hidden="true" /> New recipe
              </button>
              {record && <button type="button" onClick={copy} disabled={busy} className={secondaryButton} data-testid="copy-recipe-btn"><Copy className="h-4 w-4" aria-hidden="true" /> Copy</button>}
              {record && (
                <button type="button" onClick={() => setDeleting(true)} disabled={busy} aria-label="Delete this recipe" className={`${secondaryButton} !px-3`} data-testid="delete-recipe-btn">
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
            {openId === "example" && !draft.dirty && (
              <p className="mt-4 rounded-lg border border-[#EC5B13]/50 p-3 text-sm text-zinc-200" data-testid="example-note">
                This is an example with made-up prices. Change anything, or tap New recipe to start your own.
              </p>
            )}
            <div className="mt-4">
              <label htmlFor="recipe-name" className="mb-1.5 block text-sm font-medium text-zinc-200">Recipe name</label>
              <input id="recipe-name" value={form.name} maxLength={120} onChange={(event) => setForm({ name: event.target.value })}
                className={`${fieldClass} text-lg font-bold ${shown("recipe-name") ? "!border-red-400" : ""}`} placeholder="e.g. Green chile pork" />
              <Problem>{shown("recipe-name")}</Problem>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <NumberField id="batch_yield" label="Servings per batch" {...RULES.batch_yield} value={form.batch_yield} error={shown("batch_yield")}
                onChange={(n, info) => setForm({ batch_yield: typed(n, info) })} />
              <NumberField id="waste_percent" label="Waste" suffix="%" {...RULES.waste_percent} value={form.waste_percent} error={shown("waste_percent")}
                onChange={(n, info) => setForm({ waste_percent: typed(n, info) })} />
              {[["prep_time", "Prep minutes"], ["cook_time", "Cook minutes"]].map(([field, label]) => (
                <NumberField key={field} id={field} label={label} {...RULES[field]} value={form[field]} error={shown(field)}
                  hint={form[field] >= 60 ? formatMinutes(form[field]) : undefined}
                  onChange={(n, info) => setForm({ [field]: typed(n, info) })} />
              ))}
            </div>
            <p className="mt-2 text-xs text-zinc-400">Waste is the share you trim away or lose. Need 4.5 lb at 30% waste? Buy 6.43 lb.</p>
          </section>

          <div className="grid items-start gap-4 lg:grid-cols-2">
            <section className={cardClass} data-testid="ingredients-list">
              <h2 className="font-heading text-2xl">Ingredients</h2>
              <p className="text-sm text-zinc-400">Enter what ends up in the food. We add the waste.</p>
              <ul className="mt-3 space-y-3">
                {form.ingredients.map((item, index) => {
                  const id = `ing-${item.id}`;
                  const bought = keep && Number(item.qty) > 0 ? Number(item.qty) / keep : null;
                  return (
                    <li key={item.id} className="smoke-well rounded-xl p-3" data-testid="ingredient-row">
                      <div className="flex items-end gap-2">
                        <div className="min-w-0 flex-1">
                          <label htmlFor={`${id}-name`} className="mb-1.5 block text-sm font-medium text-zinc-200">Ingredient {index + 1}</label>
                          <input id={`${id}-name`} value={item.name} onChange={(event) => setRow(item.id, { name: event.target.value })}
                            className={`${fieldClass} font-bold ${shown(`${id}-name`) ? "!border-red-400" : ""}`} placeholder="Name" />
                        </div>
                        <button type="button" aria-label={`Remove ${item.name || `ingredient ${index + 1}`}`} className={`${secondaryButton} !w-11 shrink-0 !px-0`}
                          onClick={() => removeFrom("ingredients", item, item.name || `ingredient ${index + 1}`)}>
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                      <Problem>{shown(`${id}-name`)}</Problem>
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <NumberField id={`${id}-qty`} label="Amount" {...RULES.qty} value={item.qty} error={shown(`${id}-qty`)}
                          onChange={(n, info) => setRow(item.id, { qty: typed(n, info) })} />
                        <UnitSelect id={`${id}-unit`} label="Unit" value={item.unit} onChange={(unit) => setRow(item.id, { unit, ...repriced(item, unit) })} />
                        <NumberField id={`${id}-price`} label={`Price ${perUnit(item.unit)}`} prefix="$" {...RULES.unitCost} value={item.unitCost}
                          error={shown(`${id}-price`)} onChange={(n, info) => setRow(item.id, { unitCost: typed(n, info) })} />
                        <div className="min-w-0 self-end pb-1 text-right" data-testid="line-cost">
                          <p className="font-mono text-lg font-bold text-[#F4793B]">{keep && Number(item.unitCost) > 0 && bought ? formatCost(lineTotal(item) / keep) : "—"}</p>
                          {bought && <p className="text-xs text-zinc-400">buy {formatBuy(bought, item.unit)}</p>}
                        </div>
                      </div>
                      <button type="button" aria-expanded={Boolean(helperOpen[item.id])} onClick={() => setHelperOpen((now) => ({ ...now, [item.id]: !now[item.id] }))}
                        className="mt-1 inline-flex min-h-[44px] items-center text-sm font-semibold text-[#F4793B] underline">
                        I buy it by the case
                      </button>
                      {helperOpen[item.id] && <CaseHelper item={item} onChange={(changes) => setRow(item.id, changes)} />}
                    </li>
                  );
                })}
              </ul>
              <button type="button" id="add-ingredient" className={`${secondaryButton} mt-3 w-full`} data-testid="add-ingredient-btn"
                onClick={() => setForm((now) => ({ ingredients: [...now.ingredients, emptyRow(nextId(now.ingredients))] }))}>
                <Plus className="h-4 w-4" aria-hidden="true" /> Add ingredient
              </button>
              <Problem>{shown("add-ingredient")}</Problem>
              <dl className="mt-4 space-y-1 border-t border-white/10 pt-3 text-sm" data-testid="batch-totals">
                <div className="flex justify-between gap-3"><dt className="text-zinc-400">What goes in the food</dt><dd className="font-mono">{unusable ? "—" : formatCost(cost.subtotal)}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-zinc-400">Waste</dt><dd className="font-mono">{unusable ? "—" : formatCost(roundMoney(cost.total) - roundMoney(cost.subtotal))}</dd></div>
                <div className="flex justify-between gap-3 font-bold"><dt>One batch costs</dt><dd className="font-mono">{unusable ? "—" : formatCost(cost.total)}</dd></div>
              </dl>
              {keep && form.ingredients.some((item) => Number(item.qty) > 0 && isRoundedUp(Number(item.qty) / keep, item.unit)) && (
                <p className="mt-2 text-sm text-zinc-400">Things sold whole are rounded up in what to buy. The cost counts only what you use.</p>
              )}
              {unmeasured > 0 && <p className="mt-2 text-sm text-[#F4793B]">{unmeasured} ingredient{unmeasured === 1 ? " has" : "s have"} a price but no amount, so the real cost is higher.</p>}
              {unpriced > 0 && <p className="mt-2 text-sm text-[#F4793B]">{unpriced} ingredient{unpriced === 1 ? " has" : "s have"} no price, so the real cost is higher.</p>}
            </section>

            <section className={cardClass} data-testid="cooking-steps">
              <h2 className="font-heading text-2xl">Method</h2>
              <ol className="mt-3 space-y-3">
                {form.steps.map((step, index) => (
                  <li key={step.id} className="smoke-well rounded-xl p-3">
                    <div className="flex items-end gap-2">
                      <label className="min-w-0 flex-1 text-sm font-medium text-zinc-200">
                        <span className="mb-1.5 block">Step {index + 1}</span>
                        <input className={fieldClass} value={step.title} placeholder="e.g. Smoke" onChange={(event) => setStep(step.id, { title: event.target.value })} />
                      </label>
                      <button type="button" aria-label={`Remove step ${index + 1}`} className={`${secondaryButton} !w-11 shrink-0 !px-0`}
                        onClick={() => removeFrom("steps", step, `step ${index + 1}`)}>
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      {[["time", "Time", "e.g. 6 h"], ["temp", "Temperature", "e.g. 225°F"]].map(([field, label, example]) => (
                        <label key={field} className="min-w-0 text-sm font-medium text-zinc-200">
                          <span className="mb-1.5 block">{label}</span>
                          <input className={fieldClass} value={step[field]} placeholder={example} onChange={(event) => setStep(step.id, { [field]: event.target.value })} />
                        </label>
                      ))}
                    </div>
                    <label className="mt-2 block text-sm font-medium text-zinc-200">
                      <span className="mb-1.5 block">What to do</span>
                      <textarea className={`${fieldClass} min-h-32 text-base leading-relaxed [field-sizing:content]`} value={step.content}
                        placeholder="Write it so a new cook can follow it." onChange={(event) => setStep(step.id, { content: event.target.value })} />
                    </label>
                  </li>
                ))}
              </ol>
              <button type="button" className={`${secondaryButton} mt-3 w-full`} data-testid="add-step-btn"
                onClick={() => setForm((now) => ({ steps: [...now.steps, { id: nextId(now.steps), title: "", time: "", temp: "", content: "" }] }))}>
                <Plus className="h-4 w-4" aria-hidden="true" /> Add step
              </button>
            </section>
          </div>

          {clean && (
            <section className={cardClass} data-testid="next-steps">
              <h2 className="font-heading text-2xl">Next</h2>
              {staleCost && <p className="mt-1 text-sm text-zinc-300">This recipe was saved at {formatCost(record.cost_per_serving)} a serving. With waste worked out as above it is {formatCost(cost.costPerServing)}. Save it again to update.</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                <Link to={`/scaling-prep?recipe=${encodeURIComponent(record.id)}`} className={primaryButton}>Scale it for a busy day</Link>
                <Link to={`/break-even?recipe=${encodeURIComponent(record.id)}`} className={secondaryButton}>Use this cost in Break-Even</Link>
              </div>
            </section>
          )}

          {/* Fixed on phones, so that it is always in the same place and messages are always above it. */}
          <div ref={saveBar} data-testid="save-bar" className="smoke-bar fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t border-white/10 px-4 py-2 sm:px-6 lg:sticky lg:bottom-0 lg:-mx-6 print:hidden">
            <SaveStatus work={{ ...draft, saving, saved: clean ? true : draft.dirty ? false : undefined }} next={false} />
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
              <p className="min-w-0 text-xs text-zinc-400">{(unpriced && priced) || unmeasured ? "Cost per serving, not complete" : "Cost per serving"}
                <span className="block font-mono text-xl font-bold text-[#F4793B]" data-testid="cost-per-serving">{perServing}</span>
              </p>
              <div className="flex gap-2">
                <button type="button" onClick={exportPdf} className={`${secondaryButton} !px-3`}><Download className="h-4 w-4" aria-hidden="true" /> <span className="max-[359px]:sr-only">PDF</span></button>
                <button type="button" onClick={() => (openId === "example" && !draft.dirty ? setAskExample(true) : save())} disabled={busy || (clean && !staleCost)} className={`${primaryButton} !px-4`} data-testid="save-recipe-btn">
                  {saving ? "Saving…" : clean && !staleCost ? "Saved" : "Save recipe"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <Dialog open={Boolean(clash)} onClose={() => setClash(null)} title="That name is taken">
        {clash && (
          <>
            <p>You already have a recipe called “{clash.name}”.</p>
            <p className="mt-2 text-sm text-zinc-300">Replace it deletes the old one for good. Keep both saves this one as “{freeName(clash.name, library || [])}”.</p>
            <div className="mt-4 grid gap-2">
              <button type="button" data-autofocus className={primaryButton} onClick={() => save({ ...clash.options, name: freeName(clash.name, library) })}>Keep both</button>
              <button type="button" className={secondaryButton} onClick={() => save({ ...clash.options, replace: true })}>Replace it</button>
              <button type="button" className={secondaryButton} onClick={() => setClash(null)}>Cancel</button>
            </div>
          </>
        )}
      </Dialog>
      <ChangedElsewhere
        conflict={conflict} onClose={() => setConflict(null)}
        onKeepMine={() => save({ ...conflict.options, overwrite: true })}
        onUseOther={() => { setConflict(null); draft.clear(); setAttempt((count) => count + 1); }}
      />
      <Dialog
        open={askExample} onClose={() => setAskExample(false)} title="This is still our example"
        actions={<>
          <button type="button" className={secondaryButton} onClick={() => setAskExample(false)} data-autofocus>Go back</button>
          <button type="button" className={primaryButton} onClick={() => { setAskExample(false); save({ name: `${EXAMPLE.name}${EXAMPLE_MARK}` }); }} data-testid="save-example-btn">Save the example</button>
        </>}
      >
        <p>Its prices are made up. Go back and put in your own dish, or save it as “{EXAMPLE.name}{EXAMPLE_MARK}” to try things out.</p>
      </Dialog>
      <Dialog open={renaming} onClose={() => setRenaming(false)} title="You changed the name">
        <p>“{record?.name}” is now “{form.name.trim()}”. Is this another recipe?</p>
        <div className="mt-4 grid gap-2">
          <button type="button" data-autofocus className={primaryButton} onClick={() => save({ asNew: true })} data-testid="save-as-new-btn">Save as a new recipe, keep both</button>
          <button type="button" className={secondaryButton} onClick={() => save({ rename: true })} data-testid="rename-recipe-btn">Only rename it</button>
          <button type="button" className={secondaryButton} onClick={() => setRenaming(false)}>Cancel</button>
        </div>
      </Dialog>
      <Dialog open={deleting} onClose={() => setDeleting(false)} title="Delete this recipe?"
        actions={<>
          <button type="button" className={secondaryButton} onClick={() => setDeleting(false)}>Keep it</button>
          <button type="button" className={primaryButton} onClick={remove}>Delete</button>
        </>}>
        <p>{record?.name} will be gone for good.</p>
      </Dialog>
    </PageShell>
  );
};

export default RecipeBuilder;
