import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bot, Loader2 } from "lucide-react";
import PageShell, { cardClass, primaryButton, secondaryButton } from "@/components/PageShell";
import { useAuth } from "@/contexts/AuthContext";
import { apiClient } from "@/lib/api";
import { PERSONAS } from "@/config/panelPersonas";
import { signInPath } from "@/lib/nextPath.mjs";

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

// Shown while the panel is closed, so people know what they would get. Written by us, and marked as made up.
const EXAMPLE = {
  summary: "A short menu with one clear favorite. Tighten the prep before adding anything new.",
  seats: [
    { seat: "food_cost", rating: "workable", strength: "Pulled pork and slaw share ingredients, so less goes to waste.", concern: "The brisket costs much more per plate than the rest.", next_step: "Weigh one portion of each item and price it." },
    { seat: "line_speed", rating: "needs_work", strength: "Most of the cooking is done before opening.", concern: "Toasting buns to order will slow the window.", next_step: "Time five orders in a row at home." },
    { seat: "menu_fit", rating: "strong", strength: "One dish people can name and come back for.", concern: "Nothing for someone who does not eat meat.", next_step: "Try one meatless side on friends." },
  ],
};

const Review = ({ review, example = false }) => (
  <article className={cardClass} data-testid={example ? "panel-example" : "panel-review"}>
    {example ? (
      <h2 className="font-heading text-xl font-bold">Example review <span className="block font-sans text-sm font-semibold normal-case text-amber-300">Made up to show what you get. It is not about your menu.</span></h2>
    ) : (
      <p className="text-xs text-zinc-400">
        {new Date(review.created_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })} · Written by AI
      </p>
    )}
    <p className="mt-2 text-lg text-white">{review.summary}</p>
    <div className="mt-5 grid gap-4 md:grid-cols-3">
      {review.seats.map((seat) => {
        const [label, tone] = RATINGS[seat.rating];
        return (
          <section key={seat.seat} className="smoke-well rounded-xl p-4">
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
  const { user, loading, service } = useAuth();
  const closed = !loading && !service.panel;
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
      {closed && (
        <section className={cardClass} data-testid="panel-closed">
          <h2 className="font-heading text-2xl font-bold">The Chef Panel is not open yet</h2>
          <p className="mt-2 text-zinc-300">
            Reviews are coming soon. You do not need to sign in or do anything now.
            {panel?.reviews_left > 0 && " Your free review is saved for you."}
          </p>
          <Link to="/recipe-builder" className={`${primaryButton} mt-4`}>Write a recipe meanwhile</Link>
        </section>
      )}

      <aside className="flex gap-3 rounded-2xl border border-[#EC5B13]/40 bg-[#EC5B13]/[0.07] p-4 text-sm text-zinc-200" data-testid="panel-disclosure">
        <Bot className="h-5 w-5 shrink-0 text-[#F4793B]" />
        <p>
          <strong>This panel is simulated.</strong> No real chefs take part. The three characters are invented, and an AI writes every review. It can be wrong.
          It cannot tell you that food is safe, fully cooked, or allergen-free. Ask your health department about those.
        </p>
      </aside>

      {closed && <Review review={EXAMPLE} example />}

      <section className={cardClass} data-testid="panel-personas">
        <h2 className="font-heading text-xl font-bold">Meet the panel</h2>
        <div className="mt-4 grid gap-5 md:grid-cols-3">
          {Object.entries(PERSONAS).map(([seat, persona]) => <Persona key={seat} persona={persona} detail />)}
        </div>
        <p className="mt-4 text-xs text-zinc-400">Each character is inspired by a cooking style and era, not by any one person.</p>
      </section>

      {!loading && !user && service.panel && (
        <section className={cardClass} data-testid="panel-sign-in">
          <p className="text-zinc-300">A free account gets one free review of your menu.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link className={primaryButton} to={signInPath("/chef-panel", true)}>Make a free account</Link>
            <Link className={secondaryButton} to={signInPath("/chef-panel")}>Sign in</Link>
          </div>
        </section>
      )}
      {error && <p role="alert" className="text-red-400">{error}</p>}
      {user && !closed && !panel && !error && <p role="status">Loading…</p>}

      {panel && !closed && (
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
            {!panel.reviews_left && service.shop && <Link className="text-sm text-[#F4793B] underline" to="/pricing">A paid year comes with 10 more</Link>}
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
