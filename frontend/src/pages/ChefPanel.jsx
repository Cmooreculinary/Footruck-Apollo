import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bot, Loader2 } from "lucide-react";
import PageShell, { cardClass, primaryButton } from "@/components/PageShell";
import { useAuth } from "@/contexts/AuthContext";
import { apiClient } from "@/lib/api";
import { PERSONAS } from "@/config/panelPersonas";

const RATINGS = {
  strong: ["Strong", "text-emerald-300 border-emerald-500/40"],
  workable: ["Workable", "text-sky-300 border-sky-500/40"],
  needs_work: ["Needs work", "text-amber-300 border-amber-500/40"],
  not_enough_information: ["Needs more information", "text-zinc-300 border-white/20"],
};

const Persona = ({ persona: { name, seat, style, outlook, Icon, tone }, detail = false }) => (
  <div className="flex gap-3">
    <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${tone}`}><Icon className="h-5 w-5" aria-hidden="true" /></span>
    <div>
      <h3 className="font-bold text-white">{name}</h3>
      <p className="text-sm text-zinc-300">{seat}</p>
      {detail && <p className="mt-2 text-sm text-zinc-400">{style}. {outlook}</p>}
    </div>
  </div>
);

const Review = ({ review }) => (
  <article className={cardClass} data-testid="panel-review">
    <p className="text-xs text-zinc-500">
      {new Date(review.created_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })} · Written by AI
    </p>
    <p className="mt-2 text-lg text-white">{review.summary}</p>
    <div className="mt-5 grid gap-4 md:grid-cols-3">
      {review.seats.map((seat) => {
        const [label, tone] = RATINGS[seat.rating];
        return (
          <section key={seat.seat} className="rounded-xl border border-white/10 bg-[#0d1018] p-4">
            <Persona persona={PERSONAS[seat.seat]} />
            <span className={`mt-3 inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${tone}`}>{label}</span>
            <dl className="mt-3 space-y-3 text-sm">
              {[["What works", seat.strength], ["Main concern", seat.concern], ["Do this week", seat.next_step]].map(([term, text]) => (
                <div key={term}><dt className="font-semibold text-zinc-400">{term}</dt><dd className="text-zinc-200">{text}</dd></div>
              ))}
            </dl>
          </section>
        );
      })}
    </div>
  </article>
);

const ChefPanel = () => {
  const { user, loading } = useAuth();
  const userId = user?.user_id;
  const [panel, setPanel] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setPanel(await apiClient.getPanel());
    } catch (loadError) {
      setError(loadError.message);
    }
  }, []);

  useEffect(() => { if (userId) load(); }, [userId, load]);

  const ask = async () => {
    setBusy(true);
    setError("");
    try {
      await apiClient.requestPanelReview();
    } catch (askError) {
      setError(askError.message);
    }
    // Reload either way: a review can finish after the browser stops waiting.
    await load();
    setBusy(false);
  };

  const dish = panel?.facts.signature_dish?.name;
  const recipes = panel?.facts.recipes.map((recipe) => recipe.name) ?? [];

  return (
    <PageShell title="Chef Panel" path="/chef-panel" wide intro="Three made-up chefs look at what you plan to sell: food cost, line speed, and menu fit.">
      <aside className="flex gap-3 rounded-2xl border border-[#EC5B13]/40 bg-[#EC5B13]/[0.07] p-4 text-sm text-zinc-200" data-testid="panel-disclosure">
        <Bot className="h-5 w-5 shrink-0 text-[#F4793B]" />
        <p>
          <strong>This panel is simulated.</strong> No real chefs take part. The three characters are invented, and an AI writes every review. It can be wrong.
          It cannot tell you that food is safe, fully cooked, or allergen-free. Ask your health department about those.
        </p>
      </aside>

      <section className={cardClass} data-testid="panel-personas">
        <h2 className="font-heading text-xl font-bold">Meet the panel</h2>
        <div className="mt-4 grid gap-5 md:grid-cols-3">
          {Object.entries(PERSONAS).map(([seat, persona]) => <Persona key={seat} persona={persona} detail />)}
        </div>
        <p className="mt-4 text-xs text-zinc-500">Each character is inspired by a cooking style and era, not by any one person.</p>
      </section>

      {!loading && !user && <p><Link className="text-[#F4793B] underline" to="/login">Sign in</Link> for one free review.</p>}
      {error && <p role="alert" className="text-red-400">{error}</p>}
      {user && !panel && !error && <p role="status">Loading…</p>}

      {panel && (
        <section className={cardClass}>
          <h2 className="font-heading text-xl font-bold">What the panel will review</h2>
          {panel.ready ? (
            <ul className="mt-3 space-y-1 text-sm text-zinc-300">
              {recipes.length > 0 && <li><strong>Recipes:</strong> {recipes.join(", ")}</li>}
              {dish && <li><strong>Signature dish:</strong> {dish}</li>}
              <li>
                <strong>Average menu price:</strong> {panel.facts.average_menu_price
                  ? `$${panel.facts.average_menu_price.toFixed(2)}`
                  : <>not saved yet. <Link className="text-[#F4793B] underline" to="/break-even">Add it</Link> for a better food cost review.</>}
              </li>
              <li>
                <strong>Customers:</strong> {panel.facts.target_customers
                  ? "included"
                  : <>not saved yet. <Link className="text-[#F4793B] underline" to="/target-customer">Pick them</Link> for a better menu fit review.</>}
              </li>
            </ul>
          ) : (
            <p className="mt-3 text-zinc-300">
              Save a <Link className="text-[#F4793B] underline" to="/recipe-builder">recipe</Link> or a <Link className="text-[#F4793B] underline" to="/signature-dish">signature dish</Link> first.
            </p>
          )}
          <div className="mt-5 flex flex-wrap items-center gap-4">
            <button type="button" className={primaryButton} onClick={ask} disabled={busy || !panel.available || !panel.ready || !panel.reviews_left} data-testid="ask-panel-btn">
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {busy ? "Reviewing, up to a minute…" : "Review my menu"}
            </button>
            <span className="text-sm text-zinc-400" data-testid="reviews-left">
              {panel.reviews_left === 1 ? "1 review left" : `${panel.reviews_left} reviews left`}
            </span>
            {!panel.reviews_left && <Link className="text-sm text-[#F4793B] underline" to="/pricing">Get more reviews</Link>}
          </div>
          {!panel.available && <p role="status" className="mt-3 text-sm text-amber-300">The panel is not open yet. Your free review is saved for you.</p>}
          <p className="mt-4 text-xs text-zinc-500">
            The items above are sent to Anthropic, the company that runs the AI. Your name, email, and payment details are not. <Link className="underline" to="/privacy">Privacy</Link>
          </p>
        </section>
      )}

      {panel?.reviews.map((review) => <Review key={review.id} review={review} />)}
    </PageShell>
  );
};

export default ChefPanel;
