import React, { useState } from "react";
import { Link } from "react-router-dom";
import { Trash2, X } from "lucide-react";
import PageShell, { cardClass, fieldClass, primaryButton, secondaryButton } from "@/components/PageShell";
import SaveStatus from "@/components/SaveStatus";
import useSavedWork from "@/hooks/useSavedWork";
import { apiClient } from "@/lib/api";
import { undoToast } from "@/lib/undoToast";

// pending: what sits in the flavor box and has not been added yet. It counts.
const BLANK = { name: "", narrative: "", primary_component: "", x_factor: "", flavor_profiles: [], pending: "" };
const withPending = (dish) => {
  const word = dish.pending.trim().toUpperCase();
  return !word || dish.flavor_profiles.includes(word) ? dish.flavor_profiles : [...dish.flavor_profiles, word];
};
const fromSaved = (record) => ({
  name: record.name || "",
  narrative: record.narrative || "",
  primary_component: record.primary_component || "",
  x_factor: record.x_factor || "",
  flavor_profiles: record.flavor_profiles || [],
  pending: "",
});
const REQUIRED = [
  ["name", "dish-name", "Give the dish a name."],
  ["narrative", "dish-story", "Write a line or two about it."],
  ["primary_component", "dish-main", "Name the main ingredient."],
];

const SignatureDishDeveloper = () => {
  const [tried, setTried] = useState(false);
  const work = useSavedWork({
    key: "dish",
    load: () => apiClient.getLatestDish(),
    save: (dish, _options, { base }) => apiClient.saveDish({
      name: dish.name.trim(),
      narrative: dish.narrative,
      primary_component: dish.primary_component,
      x_factor: dish.x_factor,
      flavor_profiles: withPending(dish),
      status: "draft",
    }, { base }),
    fromSaved,
    initial: BLANK,
  });
  const dish = work.value || BLANK;
  const set = (changes) => work.setValue((now) => ({ ...now, ...changes }));
  const errorFor = (field) => (tried && !dish[field].trim() ? REQUIRED.find(([name]) => name === field)[2] : "");

  const save = () => {
    const missing = REQUIRED.find(([field]) => !dish[field].trim());
    setTried(true);
    if (!missing) return work.save();
    const box = document.getElementById(missing[1]);
    box.scrollIntoView({ block: "center" });
    box.focus({ preventScroll: true });
  };

  const addFlavor = () => set({ flavor_profiles: withPending(dish), pending: "" });
  const removeFlavor = (word) => {
    const before = dish.flavor_profiles;
    set({ flavor_profiles: before.filter((item) => item !== word) });
    undoToast(`Removed ${word}`, () => set({ flavor_profiles: before }));
  };
  const clearPage = () => {
    const before = dish;
    work.setValue(BLANK);
    setTried(false);
    undoToast("Page cleared", () => work.setValue(before));
  };

  const field = (name, id, label, extra = {}) => {
    const Box = extra.rows ? "textarea" : "input";
    const error = REQUIRED.some(([key]) => key === name) ? errorFor(name) : "";
    return (
      <div>
        <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-zinc-200">{label}</label>
        <Box id={id} value={dish[name]} onChange={(event) => set({ [name]: event.target.value })} aria-invalid={error ? true : undefined}
          className={`${fieldClass} text-base ${error ? "!border-red-400" : ""}`} data-testid={`${id}-input`} {...extra} />
        {error && <p role="alert" className="mt-1 text-sm text-red-300">{error}</p>}
      </div>
    );
  };

  return (
    <PageShell path="/signature-dish" intro="The one plate people come back for. Pin it down here, then build your menu around it.">
      {work.status === "loading" && <p role="status" className="text-zinc-400">Loading your dish…</p>}
      {work.status === "failed" && (
        <div role="alert" className={cardClass}>
          <p className="text-red-300">Your dish could not be loaded. {work.error}</p>
          <button type="button" className={`${secondaryButton} mt-3`} onClick={work.retry}>Try again</button>
        </div>
      )}
      {work.status === "ready" && (
        <>
          <section className={`${cardClass} space-y-4`}>
            {field("name", "dish-name", "Dish name", { maxLength: 120, placeholder: "e.g. Short rib street tacos" })}
            {field("narrative", "dish-story", "The story behind it", { rows: 5, maxLength: 500, placeholder: "Where it comes from and why people will love it." })}
            <p className="!mt-1 text-xs text-zinc-400">{dish.narrative.length} of 500 characters</p>
            {field("primary_component", "dish-main", "Main ingredient", { placeholder: "e.g. Braised short rib" })}
            {field("x_factor", "dish-twist", "What makes it different (optional)", { placeholder: "e.g. House yuzu chimichurri" })}
            <div>
              <label htmlFor="flavor" className="mb-1.5 block text-sm font-medium text-zinc-200">Flavor words (optional)</label>
              <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); addFlavor(); }}>
                <input id="flavor" value={dish.pending} maxLength={30} onChange={(event) => set({ pending: event.target.value })}
                  className={`${fieldClass} min-w-0 text-base`} placeholder="e.g. smoky" />
                <button type="submit" className={secondaryButton} data-testid="add-profile-btn">Add</button>
              </form>
              <ul className="mt-2 flex flex-wrap gap-2">
                {dish.flavor_profiles.map((word, index) => (
                  <li key={`${word}-${index}`}>
                    <button type="button" onClick={() => removeFlavor(word)} aria-label={`Remove ${word}`}
                      className="inline-flex min-h-[44px] items-center gap-2 break-all rounded-full border border-[#EC5B13]/60 px-4 text-sm font-bold text-[#F4793B]">
                      {word}<X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          <div>
            <SaveStatus work={work} className="mb-2" />
            <div className="flex flex-wrap justify-between gap-2">
              <button type="button" onClick={clearPage} className={secondaryButton}><Trash2 className="h-4 w-4" aria-hidden="true" /> Clear page</button>
              <button type="button" onClick={save} disabled={work.saving} className={primaryButton} data-testid="save-dish-btn">
                {work.saving ? "Saving…" : "Save dish"}
              </button>
            </div>
          </div>

          {work.saved && !work.dirty && (
            <section className={cardClass} data-testid="next-steps">
              <h2 className="font-heading text-2xl">Next</h2>
              <p className="mt-1 text-zinc-400">Write the recipe and find out what one serving costs.</p>
              <Link to="/recipe-builder" className={`${primaryButton} mt-3`}>Go to Recipe Builder</Link>
            </section>
          )}
        </>
      )}
    </PageShell>
  );
};

export default SignatureDishDeveloper;
