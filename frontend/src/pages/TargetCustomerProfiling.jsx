import React, { useState } from "react";
import { Link } from "react-router-dom";
import { Briefcase, GraduationCap, Camera, PartyPopper, UsersRound, Check } from "lucide-react";
import PageShell, { cardClass, fieldClass, primaryButton, secondaryButton } from "@/components/PageShell";
import SaveStatus from "@/components/SaveStatus";
import useSavedWork from "@/hooks/useSavedWork";
import { apiClient } from "@/lib/api";

// Rough starting points for a new owner to check against their own town. Spend is in dollars.
const GROUPS = [
  { id: "corporate", icon: Briefcase, title: "Office workers", desc: "Short lunch breaks. They value speed.", spend: [15, 22], per: "person", busy: "11:30 a.m. to 1:30 p.m.", wants: ["Fast service", "Healthy choices", "Good quality"], dislikes: ["Long waits", "Heavy, greasy food", "Nowhere to sit"] },
  { id: "student", icon: GraduationCap, title: "Students", desc: "Watch their money. Out late, often in groups.", spend: [8, 12], per: "person", busy: "5 p.m. to 10 p.m.", wants: ["Low prices", "Big portions", "Late hours"], dislikes: ["High prices", "Boring choices", "Long lines"] },
  { id: "tourist", icon: Camera, title: "Visitors", desc: "Want something local. Busiest on weekends.", spend: [18, 28], per: "person", busy: "noon to 8 p.m.", wants: ["Something new", "Food worth a photo", "Local flavor"], dislikes: ["Hard to find you", "No reviews", "Unclear menu"] },
  { id: "event", icon: PartyPopper, title: "Event crowds", desc: "Already there and want to get back to the fun.", spend: [12, 18], per: "person", busy: "while the event runs", wants: ["Easy to carry", "Quick service", "Comfort food"], dislikes: ["Long lines", "Few choices", "High prices"] },
  { id: "families", icon: UsersRound, title: "Families", desc: "Order for several people, with kids along.", spend: [35, 55], per: "family", busy: "11 a.m. to 3 p.m.", wants: ["Kids' choices", "Good value", "Seating"], dislikes: ["Messy food", "No kids' menu", "Slow service"] },
];

const SPENDING = [
  { sign: "$", word: "Careful", note: "careful with money" },
  { sign: "$$", word: "Middle", note: "middle spenders" },
  { sign: "$$$", word: "Comfortable", note: "comfortable spenders" },
  { sign: "$$$$", word: "Premium", note: "happy to pay for the best" },
];

// Any age saved from before still shows, even one that is not on this list.
const AGES = [16, 18, 21, 25, 30, 35, 40, 45, 50, 55, 60, 65];
const BLANK = { archetypes: [], age_range: [25, 45], income_level: 1 };
const fromSaved = (record) => ({ archetypes: record.archetypes, age_range: record.age_range, income_level: record.income_level });
const unique = (lists) => [...new Set(lists.flat())];

const TargetCustomerProfiling = () => {
  const [tried, setTried] = useState(false);
  const work = useSavedWork({
    key: "customers",
    load: () => apiClient.getLatestCustomerProfile(),
    save: (value, _options, { base }) => apiClient.saveCustomerProfile(value, { base }),
    fromSaved,
    initial: BLANK,
  });
  const { archetypes, age_range: ages, income_level: level } = work.value || BLANK;
  const set = (changes) => work.setValue((now) => ({ ...now, ...changes }));
  const picked = GROUPS.filter((group) => archetypes.includes(group.id));

  const toggle = (id) => set({ archetypes: archetypes.includes(id) ? archetypes.filter((item) => item !== id) : [...archetypes, id] });
  const save = () => {
    setTried(true);
    if (archetypes.length) return work.save();
    document.getElementById("groups").scrollIntoView({ block: "start" });
  };

  return (
    <PageShell path="/target-customer" wide intro="Pick who you expect at your window. It helps you set prices, hours and the menu.">
      {work.status === "loading" && <p role="status" className="text-zinc-400">Loading your customers…</p>}
      {work.status === "failed" && (
        <div role="alert" className={cardClass}>
          <p className="text-red-300">Your customers could not be loaded. {work.error}</p>
          <button type="button" className={`${secondaryButton} mt-3`} onClick={work.retry}>Try again</button>
        </div>
      )}
      {work.status === "ready" && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
          <div className="min-w-0 space-y-4">
            <fieldset id="groups" className={`${cardClass} scroll-mt-20`} data-testid="archetypes-section">
              <legend className="sr-only">Kinds of customers</legend>
              <h2 className="font-heading text-2xl">Who will you serve?</h2>
              <p className="text-sm text-zinc-400">Pick all that fit.</p>
              {tried && !archetypes.length && <p role="alert" className="mt-1 text-sm text-red-300">Pick at least one kind of customer to save.</p>}
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {GROUPS.map((group) => {
                  const Icon = group.icon;
                  const on = archetypes.includes(group.id);
                  return (
                    <button type="button" key={group.id} aria-pressed={on} onClick={() => toggle(group.id)} data-testid={`archetype-${group.id}`}
                      className={`flex items-start gap-3 rounded-xl border-2 p-4 text-left ${on ? "border-[#EC5B13] bg-[#EC5B13]/10" : "border-white/15"}`}>
                      <Icon className={`h-6 w-6 shrink-0 ${on ? "text-[#F4793B]" : "text-zinc-400"}`} aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        <span className="block font-bold text-white">{group.title}</span>
                        <span className="block text-sm text-zinc-400">{group.desc}</span>
                      </span>
                      {on && <Check className="h-5 w-5 shrink-0 text-[#F4793B]" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <section className={cardClass} data-testid="demographics-section">
              <h2 className="font-heading text-2xl">Ages</h2>
              <div className="mt-2 grid max-w-xs grid-cols-2 gap-3">
                {["Youngest", "Oldest"].map((label, end) => (
                  <label key={label} className="text-sm text-zinc-300">
                    {label}
                    <select
                      className={`${fieldClass} mt-1`} value={ages[end]} data-testid={`age-${label.toLowerCase()}`}
                      onChange={(event) => {
                        // Moving one end past the other carries it along, so the range is never upside down.
                        const age = Number(event.target.value);
                        set({ age_range: end === 0 ? [age, Math.max(age, ages[1])] : [Math.min(age, ages[0]), age] });
                      }}
                    >
                      {[...new Set([...AGES, ages[end]])].sort((a, b) => a - b).map((age) => <option key={age} value={age}>{age === 65 ? "65 or older" : age}</option>)}
                    </select>
                  </label>
                ))}
              </div>
              <h2 className="mt-4 font-heading text-2xl">How they spend</h2>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {SPENDING.map((item, index) => (
                  <button type="button" key={item.sign} aria-pressed={level === index} onClick={() => set({ income_level: index })} data-testid={`income-${item.sign}`}
                    className={`min-h-[52px] rounded-lg border-2 px-1 py-1.5 text-sm leading-tight ${level === index ? "border-[#EC5B13] bg-[#EC5B13]/10 font-bold text-[#F4793B]" : "border-white/15 text-zinc-300"}`}>
                    <span className="block font-mono">{item.sign}</span>{item.word}
                  </button>
                ))}
              </div>
            </section>
          </div>

          <aside className={cardClass} data-testid="preview" aria-live="polite">
            <h2 className="font-heading text-2xl">Your crowd</h2>
            {!picked.length ? (
              <p className="mt-2 text-zinc-400">Pick a kind of customer and a sketch of your crowd shows up here.</p>
            ) : (
              <>
                <p className="mt-1">{picked.map((group) => group.title).join(", ")}. Ages {ages[0]} to {ages[1]}, {SPENDING[level]?.note}.</p>
                <p className="mt-3 rounded-lg border border-[#EC5B13]/50 p-3 text-sm text-zinc-300">The dollar amounts and hours are typical starting points, not facts about your town. Check them yourself.</p>
                <ul className="mt-3 space-y-3">
                  {picked.map((group) => (
                    <li key={group.id} className="smoke-well rounded-xl p-3">
                      <h3 className="font-bold">{group.title}</h3>
                      <p className="text-sm text-zinc-300">Try an order around <span className="font-mono font-bold text-white">${Math.round(group.spend[0] + ((group.spend[1] - group.spend[0]) * level) / 3)}</span> per {group.per} (typical ${group.spend[0]} to ${group.spend[1]}).</p>
                      <p className="text-sm text-zinc-300">Often busy: {group.busy.replace(/\.$/, "")}.</p>
                    </li>
                  ))}
                </ul>
                <h3 className="mt-4 font-bold">What they want</h3>
                <p className="text-sm text-zinc-300">{unique(picked.map((group) => group.wants)).join(" · ")}</p>
                <h3 className="mt-3 font-bold">What puts them off</h3>
                <p className="text-sm text-zinc-300">{unique(picked.map((group) => group.dislikes)).join(" · ")}</p>
              </>
            )}
            <SaveStatus work={work} className="mt-4" />
            <button type="button" onClick={save} disabled={work.saving} className={`${primaryButton} mt-2 w-full`} data-testid="save-profile-btn">
              {work.saving ? "Saving…" : "Save customers"}
            </button>
            {work.saved && !work.dirty && (
              <p className="mt-3 text-sm text-zinc-400" data-testid="next-steps">
                Have one special plate in mind for them? <Link to="/signature-dish" className="font-semibold text-[#F4793B] underline">Write it down in Signature Dish</Link>.
              </p>
            )}
          </aside>
        </div>
      )}
    </PageShell>
  );
};

export default TargetCustomerProfiling;
