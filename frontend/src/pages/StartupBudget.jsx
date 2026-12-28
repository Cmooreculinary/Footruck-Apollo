import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Printer, X } from "lucide-react";
import { toast } from "sonner";
import PageShell, { cardClass, fieldClass, primaryButton, secondaryButton } from "@/components/PageShell";
import TruckPicker from "@/components/TruckPicker";
import NumberField from "@/components/NumberField";
import Dialog from "@/components/Dialog";
import SaveStatus from "@/components/SaveStatus";
import useSavedWork from "@/hooks/useSavedWork";
import { drafts } from "@/lib/drafts.mjs";
import { undoToast } from "@/lib/undoToast";
import { useAuth } from "@/contexts/AuthContext";
import { useTrucks } from "@/hooks/useTrucks";
import { useWallet } from "@/hooks/useWallet";
import { apiClient } from "@/lib/api";
import { formatDollars, fromScenario } from "@/lib/breakEven.mjs";
import { buildBusinessPlan, fromSavedBudget } from "@/lib/businessPlan.mjs";
import { summarizeCrew } from "@/lib/payrollPlan.mjs";
import {
  MONTHLY_LINES, ONE_TIME_LINES, alreadyInKitchen, analyzeBudget, breakEvenWithBills, countsTruckTwice, isBlank, linesFromBreakEven,
} from "@/lib/startupBudget.mjs";

const NOTES = [
  ["concept", "What is the business?", "What you sell, and what makes it worth a stop."],
  ["owner_background", "Why you?", "Your work history and anyone helping you run it."],
  ["locations", "Where will you sell?", "Streets, events, markets, and your commissary."],
  ["marketing", "How will people find you?", "Social pages, regular spots, catering."],
];
const NUMBERS = [
  ["contingency_percent", "Extra for surprises (%)", 100],
  ["reserve_months", "Months of bills to keep in cash", 24],
  ["own_cash", "Your own cash ($)", 100_000_000],
  ["loan_amount", "Loan you want ($)", 100_000_000],
  ["loan_rate_percent", "Loan interest rate (% a year)", 100],
  ["loan_months", "Loan length (months)", 600],
];

// A line's key only tells React and drafts which row is which.
const newKey = () => `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const toLines = (lines, stem) => lines.map((line, index) => ({ key: `${stem}${index}`, label: line.label, amount: line.amount ?? null }));
const emptyNotes = { business_name: "", concept: "", owner_background: "", locations: "", marketing: "" };
const emptyBudget = () => ({
  notes: { ...emptyNotes },
  one_time: toLines(ONE_TIME_LINES.map((label) => ({ label })), "o"),
  monthly: toLines(MONTHLY_LINES.map((label) => ({ label })), "m"),
  ...Object.fromEntries(NUMBERS.map(([key]) => [key, null])),
});
const fromServer = (saved) => ({
  notes: { ...emptyNotes, ...saved.notes },
  one_time: toLines(saved.one_time, "o"),
  monthly: toLines(saved.monthly, "m"),
  ...Object.fromEntries(NUMBERS.map(([key]) => [key, saved[key] ?? null])),
});
// A blank stays blank, so the plan can say what is missing instead of counting it as free.
const numberOrBlank = (value) => (isBlank(value) ? null : Number(value));
const linesToSave = (lines) => lines
  .filter((line) => line.label.trim() || !isBlank(line.amount))
  .map((line) => ({ label: line.label.trim() || "Cost with no name", amount: numberOrBlank(line.amount) }));
const toServer = (budget) => ({
  notes: budget.notes,
  one_time: linesToSave(budget.one_time),
  monthly: linesToSave(budget.monthly),
  ...Object.fromEntries(NUMBERS.map(([key]) => [key, numberOrBlank(budget[key])])),
});

const LineEditor = ({ title, lines, onChange, suggestion, testId, children }) => {
  const update = (key, change) => onChange((all) => all.map((line) => (line.key === key ? { ...line, ...change } : line)));
  const remove = (line, index) => {
    onChange((all) => all.filter((item) => item.key !== line.key));
    undoToast(`Removed ${line.label || "a cost"}`, () => onChange((all) => [...all.slice(0, index), line, ...all.slice(index)]));
  };
  return (
    <section className={cardClass} data-testid={testId}>
      <h2 className="font-heading text-xl font-bold">{title}</h2>
      <div className="mt-4 space-y-3">
        {lines.map((line, index) => (
          <div key={line.key} className="flex flex-wrap items-start justify-end gap-2 sm:flex-nowrap">
            <input className={`${fieldClass} min-w-0 sm:!w-auto sm:flex-1`} maxLength={120} value={line.label} aria-label="Cost name" placeholder="Cost name" onChange={(event) => update(line.key, { label: event.target.value })} />
            <NumberField id={`${testId}-${line.key}`} hideLabel className="w-40" label={`Amount in dollars for ${line.label || "this cost"}`} prefix="$" min={0} max={100000000} value={line.amount} onChange={(amount) => update(line.key, { amount })} />
            <button type="button" className="flex h-11 w-11 shrink-0 items-center justify-center text-zinc-400 hover:text-white" aria-label={`Remove ${line.label || "this cost"}`} onClick={() => remove(line, index)}><X className="h-4 w-4" /></button>
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={secondaryButton} disabled={lines.length >= 60} onClick={() => onChange((all) => [...all, { key: newKey(), label: "", amount: null }])}><Plus className="h-4 w-4" /> Add a cost</button>
        {suggestion && (
          <button
            type="button" className={`${secondaryButton} py-2 text-left`}
            onClick={() => onChange((all) => (all.some((line) => line.label === suggestion.label)
              ? all.map((line) => (line.label === suggestion.label ? { ...line, amount: suggestion.amount } : line))
              : [...all, { key: newKey(), label: suggestion.label, amount: suggestion.amount }]))}
          >
            {suggestion.text}
          </button>
        )}
        {children}
      </div>
    </section>
  );
};

const PlanDocument = ({ plan }) => (
  <article className="rounded-2xl bg-white p-6 text-zinc-900 sm:p-10 print:rounded-none print:p-0" data-testid="business-plan">
    <h2 className="text-3xl font-bold">{plan.name}</h2>
    <p className="mt-1 text-sm text-zinc-600">Business plan, {new Date().toLocaleDateString(undefined, { dateStyle: "long" })}</p>
    {plan.sections.map((section) => (
      <section key={section.title} className="mt-7">
        <h3 className="break-after-avoid border-b border-zinc-300 pb-1 text-lg font-bold">{section.title}</h3>
        {section.text.map((text) => <p key={text} className="mt-2 whitespace-pre-wrap break-words">{text}</p>)}
        {section.rows.length > 0 && (
          <table className="mt-2 w-full text-sm">
            <tbody>
              {section.rows.map(([label, value], index) => (
                <tr key={index} className={`break-inside-avoid border-b border-zinc-100 ${label.startsWith("Total") ? "font-bold" : ""}`}>
                  <th scope="row" className="py-1.5 pr-4 text-left font-[inherit]">{label}</th>
                  <td className="py-1.5 text-right">{value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    ))}
    <p className="mt-8 border-t border-zinc-300 pt-3 text-xs text-zinc-600">
      Every figure was entered by the owner or worked out from the owner's figures. They are plans, not promises, and have not been checked by an accountant.
    </p>
  </article>
);

const Budget = () => {
  const truckChoice = useTrucks();
  const { truckId, ready } = truckChoice;
  const { draftOwner } = useAuth();
  const [saved, setSaved] = useState(null);
  const [scenarios, setScenarios] = useState([]);
  const [dialog, setDialog] = useState(null);

  const onScreen = useRef(truckId);
  onScreen.current = truckId;
  const fetchPlan = async () => {
    const [work, versions] = await Promise.all([apiClient.getBusinessPlan(truckId), apiClient.getBreakEvenScenarios()]);
    if (onScreen.current === truckId) { // an answer for the truck before this one can come late
      setSaved(work);
      setScenarios(versions);
    }
    return work;
  };
  const work = useSavedWork({
    key: ready ? `startup-budget:${truckId ?? ""}` : "startup-budget:waiting",
    load: async () => (ready ? (await fetchPlan()).budget : null),
    save: async (value, _options, { base }) => {
      const record = await apiClient.saveStartupBudget(toServer(value), truckId, { base });
      // The plan below shows it too, also when the rest of it cannot be fetched again just now.
      await fetchPlan().catch(() => onScreen.current === truckId && setSaved((now) => now && { ...now, budget: record }));
      return record;
    },
    fromSaved: fromServer,
    initial: emptyBudget,
  });

  const picker = <div className="print:hidden"><TruckPicker {...truckChoice} /></div>;
  if (work.status === "failed") {
    return (
      <>
        {picker}
        <p role="alert" className="text-red-300">{work.error}</p>
        <button type="button" className={secondaryButton} onClick={work.retry}>Try again</button>
      </>
    );
  }
  const budget = work.value;
  if (!ready || !budget || !saved) return <>{ready && picker}<p role="status">Loading…</p></>;

  const change = (update) => work.setValue((current) => ({ ...current, ...update }));
  const changeLines = (key) => (update) => work.setValue((current) => ({ ...current, [key]: update(current[key]) }));
  const totals = analyzeBudget(fromSavedBudget(toServer(budget)));
  const plan = buildBusinessPlan(saved);
  const weeklyWages = saved.payroll ? summarizeCrew(saved.payroll.crew_schedule).wages / 100 : 0;
  const summary = [
    [totals.neededIncomplete ? "You need, so far" : "You need", formatDollars(totals.needed)],
    ["You have, with the loan", formatDollars(totals.funding)],
    totals.gap > 0
      ? [totals.neededIncomplete ? "Still to find, so far" : "Still to find", formatDollars(totals.gap)]
      : [totals.neededIncomplete ? "Left over, before the missing costs" : "Left over", formatDollars(-totals.gap)],
    [totals.monthlyIncomplete ? "Bills each month, so far" : "Bills each month", formatDollars(totals.monthlyTotal)],
    [
      budget.loan_amount > 0 && isBlank(budget.loan_rate_percent) ? "Loan payment before interest" : "Loan payment",
      totals.loanPayment === null ? "Add the loan length" : formatDollars(totals.loanPayment),
    ],
    ["Months of bills your cash covers", totals.monthsCovered === null ? "Add your bills" : totals.monthsCovered.toFixed(1)],
  ];
  const unpriced = [...totals.unpricedOneTime, ...totals.unpricedMonthly];
  const twice = countsTruckTwice(budget.monthly, totals.loanPayment);
  const inKitchen = alreadyInKitchen(budget.one_time, saved.kitchen);

  // ---- bills to and from Break-Even ----
  const copyFrom = (scenario) => {
    setDialog(null);
    const before = budget.monthly;
    const lines = linesFromBreakEven(scenario, { hasLoan: totals.loanPayment > 0 });
    change({ monthly: lines.map((line) => ({ key: newKey(), label: line.label, amount: line.amount === "" ? null : line.amount })) });
    undoToast(`Bills copied from ${scenario.name}`, () => change({ monthly: before }));
  };
  // The same change here, for when the server did it but the list cannot be fetched again just now.
  const withVersion = (version) => setScenarios((now) => now.map((item) => (item.name === version.name ? version : item)));
  const sendTo = async (scenario) => {
    setDialog(null);
    const { id, created_at, ...before } = scenario;
    const { scenario: next, total } = breakEvenWithBills(scenario, linesToSave(budget.monthly), totals.loanPayment);
    try {
      const sent = await apiClient.saveBreakEvenScenario(next);
      // Unsaved changes on the Break-Even screen keep, with these bills in them.
      const draftKey = `break-even:${scenario.name.trim().toLowerCase()}`;
      const draft = drafts.read(draftOwner, draftKey);
      if (draft) {
        const { mode, bills } = fromScenario(next);
        drafts.write(draftOwner, draftKey, { ...draft, mode, bills, total: null });
        drafts.flush();
      }
      await fetchPlan().catch(() => withVersion(sent));
      undoToast(`${scenario.name} now has ${formatDollars(total)} of bills a month`, async () => {
        try {
          const back = await apiClient.saveBreakEvenScenario(before);
          if (draft) drafts.write(draftOwner, draftKey, draft);
          await fetchPlan().catch(() => withVersion(back));
        } catch (error) {
          toast.error("Not undone", { description: error.message });
        }
      });
    } catch (error) {
      toast.error("Not sent", { description: error.message });
    }
  };
  const choose = (type) => {
    if (scenarios.length === 1 && type === "from") copyFrom(scenarios[0]);
    else setDialog(type);
  };

  return (
    <>
      {picker}
      <form onSubmit={(event) => { event.preventDefault(); work.save(); }} noValidate className="space-y-6 print:hidden">
        <SaveStatus work={work} />
        <p className="text-sm text-zinc-400">Nothing is filled in for you. Use real quotes where you can. Enter 0 only if something is free, and remove what you do not need.</p>
        <LineEditor
          title="One-time costs" testId="one-time-costs" lines={budget.one_time} onChange={changeLines("one_time")}
          suggestion={saved.kitchen?.estimated_cost ? { label: "Kitchen equipment", amount: saved.kitchen.estimated_cost, text: `Use my kitchen estimate, ${formatDollars(saved.kitchen.estimated_cost)}` } : null}
        />
        {inKitchen.length > 0 && (
          <p className="text-sm text-amber-200" role="status" data-testid="kitchen-twice">
            Your kitchen estimate already includes this: {inKitchen.join(", ").toLowerCase()}. Enter only what you pay on top of it, or 0, so nothing is counted twice.
          </p>
        )}
        <LineEditor
          title="Bills every month" testId="monthly-costs" lines={budget.monthly} onChange={changeLines("monthly")}
          suggestion={weeklyWages ? { label: "Crew pay", amount: Math.round((weeklyWages * 5200) / 12) / 100, text: `Use my crew plan, ${formatDollars((weeklyWages * 52) / 12)} before payroll taxes` } : null}
        >
          {scenarios.length > 0 && (
            <>
              <button type="button" className={`${secondaryButton} py-2`} onClick={() => choose("from")} data-testid="copy-from-break-even">Copy bills from Break-Even</button>
              <button type="button" className={`${secondaryButton} py-2`} onClick={() => choose("to")} data-testid="copy-to-break-even">Send these bills to Break-Even</button>
            </>
          )}
        </LineEditor>
        {twice && <p className="text-sm text-amber-200" role="status">You have a truck payment in your bills and a loan below. If they are the same money, remove the truck payment so it is not counted twice.</p>}
        <p className="text-sm text-zinc-400">
          {scenarios.length === 0 && <>Save your numbers in <Link className="text-[#F4793B] underline" to="/break-even">Break-Even</Link> to copy bills between the two. </>}
          Do not add the loan payment to the bills: it is worked out from the loan below.
        </p>
        <section className={cardClass}>
          <h2 className="font-heading text-xl font-bold">Cash and loan</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {NUMBERS.map(([key, label, max]) => (
              <NumberField
                key={key} id={`budget-${key}`} data-testid={`budget-${key}`} label={label} min={0} max={max} whole={key === "loan_months"}
                value={budget[key]} onChange={(number) => change({ [key]: number })}
              />
            ))}
          </div>
        </section>
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-3" aria-label="Your totals" data-testid="budget-summary">
          {summary.map(([label, value]) => (
            <div key={label} className="smoke-well min-w-0 rounded-xl p-4">
              <p className="text-sm text-zinc-400">{label}</p>
              <p className="mt-1 break-words font-mono text-lg font-bold text-white">{value}</p>
            </div>
          ))}
          {unpriced.length > 0 && (
            <p className="col-span-full text-sm text-amber-200" data-testid="budget-unpriced">
              Not counted, because they have no price yet: {unpriced.join(", ")}.
            </p>
          )}
        </section>
        <section className={cardClass}>
          <h2 className="font-heading text-xl font-bold">In your own words</h2>
          <p className="mt-1 text-sm text-zinc-400">These print in your business plan exactly as you write them.</p>
          <label className="mt-4 block text-sm text-zinc-400">
            Business name
            <input className={`${fieldClass} mt-1`} maxLength={120} value={budget.notes.business_name} onChange={(event) => change({ notes: { ...budget.notes, business_name: event.target.value } })} />
          </label>
          {NOTES.map(([key, label, hint]) => (
            <label key={key} className="mt-4 block text-sm text-zinc-400">
              {label} <span className="text-zinc-400">{hint}</span>
              <textarea className={`${fieldClass} mt-1`} rows={3} maxLength={2000} value={budget.notes[key]} onChange={(event) => change({ notes: { ...budget.notes, [key]: event.target.value } })} data-testid={`note-${key}`} />
            </label>
          ))}
        </section>
        <button type="submit" className={primaryButton} disabled={work.saving} data-testid="save-budget-btn">{work.saving ? "Saving…" : "Save budget"}</button>
      </form>

      <section className="space-y-4">
        <div className="print:hidden">
          <h2 className="font-heading text-2xl font-bold">Your business plan</h2>
          <p className="mt-1 text-sm text-zinc-400">Built from everything you have saved. {work.dirty && "Save your budget to update it."}</p>
          {plan.missing.length > 0 && (
            <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm" data-testid="plan-missing">
              <p className="font-semibold text-amber-200">Still to add before you show a lender</p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-zinc-300">{plan.missing.map((item) => <li key={item}>{item}</li>)}</ul>
            </div>
          )}
          <button type="button" className={`${secondaryButton} mt-4`} disabled={work.dirty || !plan.sections.length} onClick={() => window.print()} data-testid="print-plan-btn">
            <Printer className="h-4 w-4" /> Print or save as PDF
          </button>
        </div>
        {plan.sections.length > 0 && <PlanDocument plan={plan} />}
      </section>

      <Dialog open={dialog !== null} onClose={() => setDialog(null)} title={dialog === "from" ? "Copy bills from Break-Even" : "Send bills to Break-Even"}>
        <p className="mb-3 text-sm text-zinc-300">
          {dialog === "from" ? "This replaces the monthly bills in this budget." : "This replaces the bills in the version you pick and saves it."}
        </p>
        <ul className="space-y-2">
          {scenarios.map((item) => (
            <li key={item.id}>
              <button type="button" className={`${secondaryButton} w-full !justify-between py-2 text-left`} onClick={() => (dialog === "from" ? copyFrom(item) : sendTo(item))}>
                <span className="min-w-0 break-words">{item.name}</span>
                <span className="shrink-0 font-mono">{formatDollars(item.fixed_expenses)} a month</span>
              </button>
            </li>
          ))}
        </ul>
      </Dialog>
    </>
  );
};

// Pro is not on sale: say so before anything else, with what can be used today.
const NotYet = ({ onSale }) => (
  <section className={cardClass} data-testid="pro-needed">
    <h2 className="font-heading text-2xl font-bold">{onSale ? "This tool is part of Pro" : "Coming soon"}</h2>
    <p className="mt-2 text-zinc-300">
      Real Budget &amp; Business Plan {onSale ? "adds" : "will add"} up your one-time costs, monthly bills, cash and loan. You {onSale ? "see" : "will see"} what you still need to open, and your saved work {onSale ? "goes" : "will go"} into a business plan you can print for a lender.
    </p>
    {onSale ? <Link to="/pricing" className={`${primaryButton} mt-4`}>See Pro</Link> : <p className="mt-2 text-zinc-300">It is part of Pro, which is not on sale yet.</p>}
    <h3 className="mt-5 font-semibold text-white">What you can use today</h3>
    <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
      <Link to="/break-even" className={secondaryButton}>Break-Even</Link>
      <Link to="/payroll" className={secondaryButton}>Payroll</Link>
      <Link to="/kitchen-outfitter" className={secondaryButton}>Equipment Showroom</Link>
    </div>
  </section>
);

const StartupBudget = () => {
  const { user, loading, service } = useAuth();
  const { wallet, error, reload } = useWallet();

  return (
    <div className="startup-budget">
      <PageShell path="/startup-budget" wide intro="Your own numbers, from buying the truck to opening day, and a plan you can take to a lender.">
        {error ? (
          <div className="space-y-3">
            <p role="alert" className="text-red-300">{error}</p>
            <button type="button" className={secondaryButton} onClick={reload}>Try again</button>
          </div>
        ) : loading || !wallet ? <p role="status">Loading…</p>
          : user && wallet.pro ? <Budget key={user.user_id} /> : <NotYet onSale={Boolean(service?.shop)} />}
      </PageShell>
    </div>
  );
};

export default StartupBudget;
