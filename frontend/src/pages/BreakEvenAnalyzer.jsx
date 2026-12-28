import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Download, FileDown, Save, Trash2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import PageShell, { cardClass, primaryButton, secondaryButton, fieldClass } from "@/components/PageShell";
import NumberField from "@/components/NumberField";
import Dialog from "@/components/Dialog";
import SaveStatus from "@/components/SaveStatus";
import useSavedWork, { baseFor } from "@/hooks/useSavedWork";
import { useAuth } from "@/contexts/AuthContext";
import { apiClient } from "@/lib/api";
import { drafts } from "@/lib/drafts.mjs";
import {
  BILLS, analyzeValue, answerFor, billsSum, billsTotal, cardFee, clearExamples, exampleValue,
  formatDollars, fromScenario, notCounted, plateCost, stillExample, toScenario,
} from "@/lib/breakEven.mjs";
import { applyImport, readBreakEvenFile, templateCsv } from "@/lib/breakEvenImport.mjs";
import { newestRecipes } from "@/lib/recipeMath.mjs";
import { monthlyPay, summarizeCrew } from "@/lib/payrollPlan.mjs";
import { roundMoney } from "@/lib/numbers.mjs";
import { pdfFailed } from "@/lib/loadProblem";
import { saveFile } from "@/lib/saveFile";
import { notKept } from "@/lib/savedToast";
import { undoToast } from "@/lib/undoToast";

const OPEN_KEY = "apollo.breakEven.open";
const FIRST_NAME = "My numbers";
const nameKey = (name) => String(name ?? "").trim().toLowerCase();
const rememberedOpen = () => { try { return localStorage.getItem(OPEN_KEY); } catch { return null; } };
const linkClass = "font-semibold text-[#F4793B] underline";

const Question = ({ number, title, children }) => (
  <section className={cardClass} aria-labelledby={`q${number}`}>
    <h2 id={`q${number}`} className="font-heading text-2xl leading-tight">
      <span className="text-[#F4793B]">{number}.</span> {title}
    </h2>
    <div className="mt-4 space-y-4">{children}</div>
  </section>
);

// A number box that says when its number is only an example.
const Box = ({ example, label, ...props }) => (
  <NumberField
    {...props}
    label={<>{label}{example && <span className="ml-2 rounded bg-amber-400/15 px-1.5 py-0.5 text-xs font-semibold text-amber-200">Example</span>}</>}
    onFocus={(event) => {
      const box = event.target;
      // Later, so the tap that focused it does not undo it; and only if they have not moved on.
      if (example) setTimeout(() => { if (document.activeElement === box) box.select(); }, 0);
    }}
  />
);

const Row = ({ label, value, strong }) => (
  <div className={`flex items-baseline justify-between gap-3 border-b border-white/10 py-1.5 ${strong ? "font-bold text-white" : "text-zinc-300"}`}>
    <dt className="min-w-0">{label}</dt>
    <dd className="shrink-0 font-mono">{value}</dd>
  </div>
);

const weeklyCents = (plans) => plans.reduce((sum, plan) => sum + summarizeCrew(plan.crew_schedule).wages, 0);

function Editor({ list, setList, open, setOpen }) {
  const { draftOwner } = useAuth();
  const [params, setParams] = useSearchParams();
  const [dialog, setDialog] = useState(null);
  const [exporting, setExporting] = useState(false);
  const fileInput = useRef(null);
  const last = useRef(null);

  const refresh = useCallback(async () => {
    const next = await apiClient.getBreakEvenScenarios();
    setList(next);
    return next;
  }, [setList]);
  // The same change here, for when the server did it but the list cannot be fetched again just now.
  const withRecord = (record) => setList((now) => [record, ...now.filter((item) => nameKey(item.name) !== nameKey(record.name))]);

  const fetched = useRef(null); // { key, record }: what the server just answered, so opening it need not wait for it again
  const work = useSavedWork({
    key: `break-even:${open}`,
    load: async () => {
      const got = fetched.current;
      fetched.current = null;
      return got?.key === open ? got.record : (await refresh()).find((item) => nameKey(item.name) === open) ?? null;
    },
    save: (value, name, { base }) => {
      const key = nameKey(name);
      return apiClient.saveBreakEvenScenario(toScenario(value, name), {
        base: baseFor({ base, same: key === open, replacing: list.some((item) => nameKey(item.name) === key) }),
      });
    },
    afterSave: async (record, name) => {
      const key = nameKey(name);
      await refresh().catch(() => withRecord(record));
      // After the last wait: typing may have gone on until now.
      if (key !== open) {
        fetched.current = { key, record };
        drafts.follow(draftOwner, `break-even:${open}`, `break-even:${key}`, record.created_at, notKept);
      }
      setOpen(key);
    },
    onOther: (_value, name) => setOpen(nameKey(name)),
    fromSaved: fromScenario,
    initial: exampleValue,
  });
  const ready = work.status === "ready";
  if (ready) last.current = { value: work.value, key: open };
  const value = last.current?.value;
  const currentName = list.find((item) => nameKey(item.name) === open)?.name;

  const change = (patch, ...touched) => work.setValue((current) => {
    const examples = { ...current.examples };
    touched.forEach((key) => delete examples[key]);
    return { ...current, ...(typeof patch === "function" ? patch(current) : patch), examples };
  });
  // Boxes with something in them that cannot be read. No answer is given while there is one.
  const [wrong, setWrong] = useState({});
  useEffect(() => setWrong({}), [open]);
  const markWrong = (id, info) => setWrong((now) => (Boolean(now[id]) === Boolean(info?.error) ? now : { ...now, [id]: Boolean(info?.error) }));
  const setNumber = (key) => (number, info) => { markWrong(key, info); change({ [key]: number }, key); };
  const setBill = (id, amount, info) => {
    markWrong(`bill-${id}`, info);
    change((current) => ({ bills: current.bills.map((bill) => (bill.id === id ? { ...bill, amount } : bill)) }), `bill:${id}`);
  };
  const badBox = Object.keys(wrong).find((id) => wrong[id] && document.getElementById(id));
  const showBadBox = () => {
    const box = document.getElementById(badBox);
    box?.focus({ preventScroll: true });
    box?.scrollIntoView({ block: "center" });
  };

  // ---- saved recipe ----
  const fillFromRecipe = (recipe) => {
    const cost = Number(recipe.cost_per_serving);
    setDialog(null);
    if (!(cost > 0)) {
      toast.error(`${recipe.name} has no prices yet`, { description: "Add ingredient prices in Recipe Builder, then try again." });
      return;
    }
    change({ food: roundMoney(cost) }, "food");
    const unpriced = (recipe.ingredients ?? []).some((item) => !(Number(item.unitCost) > 0));
    toast.success(`Food cost filled from ${recipe.name}`, unpriced ? { description: "Some ingredients in it have no price, so this is low." } : undefined);
  };
  const pickRecipe = async () => {
    try {
      setDialog({ type: "recipe", recipes: newestRecipes(await apiClient.getRecipes()) });
    } catch (error) {
      toast.error("Recipes not loaded", { description: error.message });
    }
  };

  const wanted = params.get("recipe");
  const handled = useRef(null);
  useEffect(() => {
    if (!ready || !wanted || handled.current === wanted) return;
    handled.current = wanted;
    (async () => {
      try {
        const recipe = (await apiClient.getRecipes()).find((item) => item.id === wanted);
        if (recipe) fillFromRecipe(recipe);
        else toast.error("That recipe was not found", { description: "Pick one with Use a saved recipe." });
      } catch (error) {
        toast.error("Recipe not loaded", { description: error.message });
      }
      setParams((current) => { current.delete("recipe"); return current; }, { replace: true });
    })();
  }, [ready, wanted]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- crew pay ----
  const fillCrew = (plans) => {
    const weekly = weeklyCents(plans);
    setDialog(null);
    if (work.value.mode === "total") {
      toast("Your bills are one total", { description: `This crew comes to ${formatDollars(monthlyPay(weekly))} a month. Change the total, or tap List each bill instead.`, duration: 12000 });
      return;
    }
    setBill("crew", monthlyPay(weekly));
    toast.success("Crew pay filled from Payroll", { description: `${formatDollars(weekly / 100)} a week × 52 ÷ 12, before payroll taxes. Save to keep it.` });
  };
  const pickCrew = async () => {
    try {
      const plans = await apiClient.getPayrollPlans();
      setCrewPlans(plans);
      if (plans.length === 1) fillCrew(plans);
      else setDialog({ type: "crew", plans });
    } catch (error) {
      toast.error("Payroll not loaded", { description: error.message });
    }
  };

  // What Payroll says, to point out when the crew pay typed here is something else.
  const [crewPlans, setCrewPlans] = useState([]);
  useEffect(() => {
    let active = true;
    apiClient.getPayrollPlans().then((plans) => { if (active) setCrewPlans(plans); }).catch(() => {});
    return () => { active = false; };
  }, []);
  const crewPay = work.value?.bills?.find((bill) => bill.id === "crew")?.amount ?? 0;
  const payrollMonth = monthlyPay(weeklyCents(crewPlans));
  const payrollFits = [payrollMonth, ...crewPlans.map((plan) => monthlyPay(weeklyCents([plan])))].some((month) => Math.abs(month - crewPay) < 1);

  // Payroll can send someone here with ?crew=<location>.
  const wantedCrew = params.get("crew");
  useEffect(() => {
    if (!ready || !wantedCrew || handled.current === `crew:${wantedCrew}`) return;
    handled.current = `crew:${wantedCrew}`;
    apiClient.getPayrollPlans().then((plans) => {
      setCrewPlans(plans);
      const plan = plans.find((item) => nameKey(item.location) === nameKey(wantedCrew));
      if (plan) fillCrew([plan]);
      (document.getElementById("bill-crew") || document.getElementById("total"))?.scrollIntoView({ block: "center" });
    }).catch((error) => toast.error("Payroll not loaded", { description: error.message }));
    setParams((current) => { current.delete("crew"); return current; }, { replace: true });
  }, [ready, wantedCrew]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- versions ----
  const saveAs = (name) => {
    setDialog(null);
    work.save(name);
  };
  const missingPrice = () => {
    if (work.value.price !== null && work.value.food !== null) return false;
    toast.error("Not saved", { description: "Add your plate price and food cost first." });
    return true;
  };
  const save = (name) => {
    if (badBox) {
      toast.error("Not saved", { description: "Fix the box marked in red first." });
      showBadBox();
      return;
    }
    if (missingPrice()) return;
    if (stillExample(work.value).length) setDialog({ type: "examples", name });
    else saveAs(name);
  };
  const askName = () => { if (!missingPrice()) setDialog({ type: "name", name: "" }); };

  const [removing, setRemoving] = useState(false);
  const busy = work.saving || removing; // the version on screen stays there meanwhile
  const remove = async (record) => {
    setRemoving(true);
    try {
      await apiClient.deleteBreakEvenScenario(record.id);
      // Its unsaved changes go with it, and come back with it.
      const draftKey = `break-even:${nameKey(record.name)}`;
      const unsaved = drafts.read(draftOwner, draftKey);
      drafts.remove(draftOwner, draftKey);
      const rest = list.filter((item) => item.id !== record.id);
      const next = await refresh().catch(() => { setList(rest); return rest; });
      const wasOpen = nameKey(record.name) === open;
      if (wasOpen) {
        fetched.current = { key: nameKey(next[0]?.name), record: next[0] ?? null };
        setOpen(nameKey(next[0]?.name));
      }
      const { id, created_at, ...fields } = record;
      undoToast(`Deleted ${record.name}`, async () => {
        try {
          const back = await apiClient.saveBreakEvenScenario(fields);
          if (unsaved) drafts.write(draftOwner, draftKey, unsaved, undefined, back.created_at);
          await refresh().catch(() => withRecord(back));
          if (wasOpen) setOpen(nameKey(record.name));
        } catch (error) {
          toast.error("Not brought back", { description: error.message });
        }
      });
    } catch (error) {
      toast.error("Not deleted", { description: error.message });
    } finally {
      setRemoving(false);
    }
  };

  // ---- files ----
  const onFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      setDialog({ type: "import", result: readBreakEvenFile(file.name, await file.text()) });
    } catch (error) {
      toast.error("File not read", { description: error.message, duration: 9000 });
    }
  };
  const takeImport = (result) => {
    const before = work.value;
    setDialog(null);
    work.setValue(applyImport(before, result));
    undoToast("Numbers from the file are in", () => work.setValue(before));
  };
  const exportPdf = async () => {
    if (badBox) {
      toast.error("PDF not made", { description: "Fix the box marked in red first." });
      showBadBox();
      return;
    }
    setExporting(true);
    try {
      const { breakEvenPdf } = await import("@/lib/pdf/breakEvenPdf");
      const name = currentName ?? FIRST_NAME;
      (await breakEvenPdf(work.value, name)).save(`break-even-${name}`);
    } catch (error) {
      pdfFailed(error);
    } finally {
      setExporting(false);
    }
  };

  if (work.status === "failed") {
    return (
      <div className="space-y-3">
        <p role="alert" className="text-red-300">{work.error}</p>
        <button type="button" className={secondaryButton} onClick={work.retry}>Try again</button>
      </div>
    );
  }
  if (!value) return <p role="status" className="min-h-screen">Loading your numbers…</p>;

  const example = value.examples ?? {};
  const examples = stillExample(value);
  const answer = badBox ? { ok: false, headline: "Fix the red box to see your answer.", detail: [] } : answerFor(value);
  const result = analyzeValue(value);
  const cost = plateCost(value);
  const extraBills = value.bills.filter((bill) => !BILLS.some((item) => item.id === bill.id));
  const nameTaken = dialog?.type === "name" && list.some((item) => nameKey(item.name) === nameKey(dialog.name));

  const removeExtra = (bill) => {
    change((current) => ({ bills: current.bills.filter((item) => item.id !== bill.id) }));
    undoToast(`Removed ${bill.label}`, () => change((current) => ({ bills: [...current.bills, bill] })));
  };
  const toTotal = () => change((current) => ({ mode: "total", total: billsSum(current.bills) || current.total }));
  const toList = () => change({ mode: "list" });

  return (
    <>
      <SaveStatus work={work} />

      {list.length > 0 && (
        <section className={cardClass} aria-labelledby="versions" data-testid="versions">
          <h2 id="versions" className="font-heading text-xl">Saved versions</h2>
          <ul className="mt-2 flex flex-wrap gap-2">
            {list.map((item) => {
              const isOpen = nameKey(item.name) === open;
              return (
                <li key={item.id} className={`flex max-w-full items-center rounded-xl border ${isOpen ? "border-[#EC5B13]" : "border-white/15"}`}>
                  <button type="button" aria-pressed={isOpen} disabled={busy} onClick={() => setOpen(nameKey(item.name))} className="min-h-[44px] min-w-0 break-words px-4 text-left text-sm font-semibold disabled:opacity-60">
                    {item.name}{isOpen && <span className="ml-2 text-xs font-normal text-zinc-400">open</span>}
                  </button>
                  <button type="button" aria-label={`Delete ${item.name}`} disabled={busy} onClick={() => remove(item)} className="flex h-11 w-11 shrink-0 items-center justify-center text-zinc-400 hover:text-white disabled:opacity-60">
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {examples.length > 0 && (
        <div className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-4 text-sm text-amber-100" data-testid="example-note">
          <p>Numbers marked <strong>Example</strong> are made up. Change each one to yours.</p>
          <button type="button" className={`${secondaryButton} mt-3`} onClick={() => work.setValue(clearExamples)}>Empty the example boxes</button>
        </div>
      )}

      <div key={last.current.key} className="grid items-start gap-6 lg:grid-cols-2">
        <div className="min-w-0 space-y-6">
          <Question number={1} title="What do you sell a plate for?">
            <Box id="price" label="Price of one plate" prefix="$" value={value.price} onChange={setNumber("price")} min={0} max={10000} example={example.price} />
          </Question>

          <Question number={2} title="What does a plate cost you?">
            <Box id="food" label="Food on the plate" prefix="$" value={value.food} onChange={setNumber("food")} min={0} max={10000} example={example.food} />
            <button type="button" className={secondaryButton} onClick={pickRecipe}>Use a saved recipe</button>
            <Box id="packaging" label="Packaging (box, fork, napkin)" prefix="$" value={value.packaging} onChange={setNumber("packaging")} min={0} max={10000} example={example.packaging} />
            <Box id="fee" label="Card fee" suffix="% of price" value={value.fee} onChange={setNumber("fee")} min={0} max={50} example={example.fee} hint="Counted as if every plate is paid by card." />
            {cost !== null && value.price !== null && (
              <p className="rounded-lg bg-black/40 p-3 text-sm text-zinc-300" data-testid="keep-line">
                A plate costs you <strong className="font-mono text-white">{formatDollars(cost)}</strong>
                {cardFee(value) > 0 && <> (card fee {formatDollars(cardFee(value))})</>}.
                You keep <strong className="font-mono text-white">{formatDollars(result.contributionMargin)}</strong> from each plate.
              </p>
            )}
          </Question>

          <Question number={3} title="What are your monthly bills?">
            {value.mode === "total" ? (
              <>
                <Box id="total" label="All your bills in a month" prefix="$" value={value.total} onChange={setNumber("total")} min={0} max={10000000} example={example.total} hint="Rent, insurance, truck, crew, fuel and everything else." />
                <button type="button" className={secondaryButton} onClick={toList}>List each bill instead</button>
              </>
            ) : (
              <>
                <p className="text-sm text-zinc-400">
                  Leave a bill blank if you do not pay it.
                  {value.total > 0 && billsSum(value.bills) === 0 && ` Your total was ${formatDollars(value.total)}. Enter each bill to replace it.`}
                </p>
                {value.bills.filter((bill) => !extraBills.includes(bill)).map((bill) => {
                  const info = BILLS.find((item) => item.id === bill.id);
                  return (
                    <div key={bill.id} className="space-y-2">
                      <Box id={`bill-${bill.id}`} label={info.yearly ? `${info.label}, for a year` : info.label} prefix="$" value={bill.amount} onChange={(amount, info) => setBill(bill.id, amount, info)} min={0} max={1000000} example={example[`bill:${bill.id}`]}
                        hint={info.yearly && bill.amount ? `${formatDollars(bill.amount / 12)} a month` : info.hint} />
                      {bill.id === "crew" && crewPlans.length > 0 && !payrollFits && (
                        <p className="text-sm text-amber-200" data-testid="payroll-differs">
                          Your Payroll comes to {formatDollars(payrollMonth)} a month{crewPlans.length > 1 && ", all plans together"}.
                        </p>
                      )}
                      {bill.id === "crew" && <button type="button" className={secondaryButton} onClick={pickCrew}>Use my payroll</button>}
                    </div>
                  );
                })}
                {extraBills.map((bill) => (
                  <div key={bill.id} className="flex items-start gap-2">
                    <Box id={`bill-${bill.id}`} className="min-w-0 flex-1" label={bill.label || "Another bill"} prefix="$" value={bill.amount} onChange={(amount, info) => setBill(bill.id, amount, info)} min={0} max={1000000} />
                    <button type="button" aria-label={`Remove ${bill.label || "this bill"}`} onClick={() => removeExtra(bill)} className="mt-7 flex h-11 w-11 shrink-0 items-center justify-center text-zinc-400 hover:text-white"><X className="h-4 w-4" /></button>
                  </div>
                ))}
                <button type="button" className={secondaryButton} onClick={toTotal}>I know my total</button>
              </>
            )}
            <dl><Row label="Total bills a month" value={formatDollars(billsTotal(value))} strong /></dl>
          </Question>

          <Question number={4} title="How many days, how many customers?">
            <Box id="days" label="Days open in a month" value={value.days} onChange={setNumber("days")} min={1} max={31} whole example={example.days} />
            <Box id="customers" label="Customers on a usual day" value={value.customers} onChange={setNumber("customers")} min={0} max={100000} whole example={example.customers} hint="We count one plate for each customer." />
          </Question>
        </div>

        <div className="min-w-0 space-y-6 lg:sticky lg:top-20">
          <section className={`${cardClass} !border-[#EC5B13]/60`} aria-label="Your answer" data-testid="answer">
            {examples.length > 0 && <p className="mb-2 text-sm font-semibold text-amber-200">Using example numbers: not your answer yet.</p>}
            <p role="status" className={`font-heading leading-tight text-white ${answer.ok ? "text-4xl" : "text-2xl"}`}>{answer.headline}</p>
            {answer.detail.map((line) => <p key={line} className="mt-2 text-zinc-300">{line}</p>)}
            {badBox && <button type="button" className={`${secondaryButton} mt-3`} onClick={showBadBox}>Show me</button>}
            {answer.ok && value.days && value.customers ? (
              <dl className="mt-4 text-sm">
                <Row label={`Money from ${result.projectedSales.toLocaleString("en-US")} ${result.projectedSales === 1 ? "plate" : "plates"}`} value={formatDollars(result.totalRevenue)} />
                <Row label="What those plates cost you" value={`-${formatDollars(result.foodCost)}`} />
                <Row label="Monthly bills" value={`-${formatDollars(billsTotal(value))}`} />
                <Row label="Left after these bills" value={formatDollars(result.netProfit)} strong />
              </dl>
            ) : null}
            <h3 className="mt-4 text-sm font-semibold text-white">Not counted</h3>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-zinc-400" data-testid="not-counted">
              {notCounted(value).map((item) => <li key={item}>{item}</li>)}
            </ul>
            <div className="mt-5 flex flex-wrap gap-3">
              <button type="button" className={primaryButton} disabled={!ready || busy} onClick={() => save(currentName ?? FIRST_NAME)} data-testid="save-plan-btn">
                <Save className="h-4 w-4" aria-hidden="true" /> {currentName ? `Save ${currentName.length > 18 ? "this version" : currentName}` : "Save"}
              </button>
              <button type="button" className={secondaryButton} disabled={!ready || busy} onClick={askName}>Save as new</button>
              <button type="button" className={secondaryButton} disabled={exporting || !ready} onClick={exportPdf} data-testid="export-pdf-btn">
                <FileDown className="h-4 w-4" aria-hidden="true" /> {exporting ? "Making PDF…" : "Download PDF"}
              </button>
            </div>
          </section>

          <section className={cardClass}>
            <h2 className="font-heading text-xl">Have your numbers in a spreadsheet?</h2>
            <p className="mt-1 text-sm text-zinc-400">Fill in our template, save it as CSV, and bring it in. You see what was read before anything changes.</p>
            <input ref={fileInput} type="file" className="hidden" aria-label="Spreadsheet file" accept=".csv,.json,.txt,text/csv,application/json" onChange={onFile} data-testid="import-file-input" />
            <div className="mt-3 flex flex-wrap gap-3">
              <button type="button" className={secondaryButton} onClick={() => fileInput.current?.click()} data-testid="import-data-btn"><Upload className="h-4 w-4" aria-hidden="true" /> Bring in a file</button>
              <button type="button" className={secondaryButton} onClick={() => saveFile("break-even-template.csv", templateCsv(), "text/csv")}><Download className="h-4 w-4" aria-hidden="true" /> Get the template</button>
            </div>
          </section>
        </div>
      </div>

      <Dialog open={dialog?.type === "recipe"} onClose={() => setDialog(null)} title="Use a saved recipe">
        {dialog?.recipes?.length ? (
          <ul className="space-y-2">
            {dialog.recipes.map((recipe) => (
              <li key={recipe.id}>
                <button type="button" className={`${secondaryButton} w-full !justify-between py-2 text-left`} onClick={() => fillFromRecipe(recipe)}>
                  <span className="min-w-0 break-words">{recipe.name}</span>
                  <span className="shrink-0 font-mono">{formatDollars(Number(recipe.cost_per_serving) || 0)} a serving</span>
                </button>
              </li>
            ))}
          </ul>
        ) : <p>You have no saved recipes yet. <Link className={linkClass} to="/recipe-builder">Write one in Recipe Builder</Link>.</p>}
      </Dialog>

      <Dialog open={dialog?.type === "crew"} onClose={() => setDialog(null)} title="Use my payroll">
        {dialog?.plans?.length ? (
          <ul className="space-y-2">
            {dialog.plans.map((plan) => (
              <li key={plan.id}>
                <button type="button" className={`${secondaryButton} w-full !justify-between py-2 text-left`} onClick={() => fillCrew([plan])}>
                  <span className="min-w-0 break-words">{plan.location}</span>
                  <span className="shrink-0 font-mono">{formatDollars(summarizeCrew(plan.crew_schedule).wages / 100)} a week</span>
                </button>
              </li>
            ))}
            <li><button type="button" className={`${primaryButton} w-full`} onClick={() => fillCrew(dialog.plans)}>Add all of them together</button></li>
          </ul>
        ) : <p>You have no saved crew plan yet. <Link className={linkClass} to="/payroll">Make one in Payroll</Link>.</p>}
      </Dialog>

      <Dialog
        open={dialog?.type === "name"} onClose={() => setDialog(null)} title="Save as new"
        actions={<button type="submit" form="version-name" className={primaryButton}>{nameTaken ? "Replace it" : "Save"}</button>}
      >
        <form id="version-name" onSubmit={(event) => { event.preventDefault(); const name = dialog.name.trim(); if (name) save(name); }}>
          <label className="block text-sm font-medium" htmlFor="version">Name this version</label>
          <input id="version" data-autofocus required maxLength={60} className={`${fieldClass} mt-1`} placeholder="Festival" value={dialog?.name ?? ""} onChange={(event) => setDialog({ type: "name", name: event.target.value })} />
          {nameTaken && <p role="alert" className="mt-2 text-sm text-amber-200">You already have a version with this name. Saving replaces it.</p>}
        </form>
      </Dialog>

      <Dialog
        open={dialog?.type === "examples"} onClose={() => setDialog(null)} title="Some numbers are examples"
        actions={<>
          <button type="button" className={secondaryButton} onClick={() => setDialog(null)} data-autofocus>Go back</button>
          <button type="button" className={primaryButton} onClick={() => saveAs(dialog.name)}>Save them as mine</button>
        </>}
      >
        <p>Still made up: {examples.join(", ")}. If you save now, they count as your numbers.</p>
      </Dialog>

      <Dialog
        open={dialog?.type === "import"} onClose={() => setDialog(null)} title="From your file"
        actions={<>
          <button type="button" className={secondaryButton} onClick={() => setDialog(null)}>Cancel</button>
          <button type="button" className={primaryButton} onClick={() => takeImport(dialog.result)} data-testid="use-import">Use these</button>
        </>}
      >
        {dialog?.result && (
          <>
            <h3 className="font-semibold">Read</h3>
            <dl className="text-sm">{dialog.result.read.map((line, index) => <Row key={index} label={line.what} value={line.value} />)}</dl>
            {dialog.result.skipped.length > 0 && (
              <>
                <h3 className="mt-4 font-semibold text-amber-200">Not read</h3>
                <ul className="mt-1 space-y-2 text-sm">
                  {dialog.result.skipped.map((line, index) => (
                    <li key={index}><strong>{line.what}</strong>{line.text && <span className="font-mono"> “{line.text}”</span>}: {line.why}</li>
                  ))}
                </ul>
              </>
            )}
            <p className="mt-4 text-sm text-zinc-400">Nothing changes until you tap Use these.</p>
          </>
        )}
      </Dialog>
    </>
  );
}

const BreakEvenAnalyzer = () => {
  const { loading, draftOwner } = useAuth();
  const [list, setList] = useState(null);
  const [open, setOpenState] = useState("");
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  const setOpen = useCallback((key) => {
    try { localStorage.setItem(OPEN_KEY, key); } catch { /* not remembered */ }
    setOpenState(key);
  }, []);

  // Which version to show: the one open last time, else the newest.
  useEffect(() => {
    if (loading) return undefined;
    let active = true;
    setList(null);
    setError("");
    apiClient.getBreakEvenScenarios()
      .then((found) => {
        if (!active) return;
        const remembered = rememberedOpen();
        setOpenState(found.some((item) => nameKey(item.name) === remembered) ? remembered : nameKey(found[0]?.name));
        setList(found);
      })
      .catch((loadError) => { if (active) setError(loadError.message); });
    return () => { active = false; };
  }, [loading, draftOwner, attempt]);

  return (
    <PageShell path="/break-even" wide intro="Four questions. Then you know how many plates a day pay your bills.">
      {error ? (
        <div className="space-y-3">
          <p role="alert" className="text-red-300">{error}</p>
          <button type="button" className={secondaryButton} onClick={() => setAttempt((count) => count + 1)}>Try again</button>
        </div>
      ) : list === null
        ? <p role="status" className="min-h-screen">Loading your numbers…</p>
        : <Editor key={draftOwner} list={list} setList={setList} open={open} setOpen={setOpen} />}
    </PageShell>
  );
};

export default BreakEvenAnalyzer;
