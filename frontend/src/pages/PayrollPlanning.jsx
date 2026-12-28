import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Copy, FilePlus2, Plus, Printer, Save, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import PageShell, { cardClass, fieldClass, primaryButton, secondaryButton } from "@/components/PageShell";
import Dialog from "@/components/Dialog";
import SaveStatus from "@/components/SaveStatus";
import useSavedWork, { baseFor } from "@/hooks/useSavedWork";
import { useAuth } from "@/contexts/AuthContext";
import { apiClient } from "@/lib/api";
import { drafts } from "@/lib/drafts.mjs";
import {
  DAYS, MAX_CREW_MEMBERS, OVERTIME_URL, PAYROLL_PLAN_VERSION, formatDuration, formatWages, minutesHint, monthlyPay, readCrew, restorePayrollDraft,
} from "@/lib/payrollPlan.mjs";
import { crewPayCounted, formatDollars } from "@/lib/breakEven.mjs";
import { notKept } from "@/lib/savedToast";
import { undoToast } from "@/lib/undoToast";

const NEW = "";
// Where a plan's unsaved changes are kept. Names are in small letters here, so a plan that someone
// calls "New" never shares a place with the plan that has no name yet.
const draftKeyOf = (key) => `payroll:${key === NEW ? "new" : key === "new" ? "New" : key}`;
const OPEN_KEY = "apollo.payroll.open";
const nameKey = (name) => String(name ?? "").trim().toLowerCase();
const rememberedOpen = () => { try { return localStorage.getItem(OPEN_KEY); } catch { return null; } };
const newId = () => `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
// The first plan starts with a name, so it can be saved as it is. Later ones ask which truck they are for.
const blankPlan = (location = "") => ({ location, crew: [] });
const person = () => ({ id: newId(), name: "", rate: "", hours: DAYS.map(() => "") });

// `errorId` points at a message shown elsewhere, for boxes too narrow to hold one.
const TextBox = ({ id, label, value, onChange, error, errorId, className = "", inputClass = "", ...input }) => (
  <div className={`min-w-0 ${className}`}>
    <label htmlFor={id} className="mb-1 block text-sm font-medium text-zinc-200">{label}</label>
    <input
      {...input} id={id} value={value} onChange={(event) => onChange(event.target.value)} autoComplete="off"
      aria-invalid={error || errorId ? true : undefined} aria-describedby={errorId ?? (error ? `${id}-error` : undefined)}
      className={`${fieldClass} min-w-0 ${inputClass} ${error || errorId ? "!border-red-400" : ""}`}
    />
    {error && <p id={`${id}-error`} className="mt-1 text-sm text-red-300">{error}</p>}
  </div>
);

/** What this crew costs in a month, and whether Break-Even knows. `saved` is the stored plan, once it matches the screen. */
const InBreakEven = ({ month, saved, only }) => {
  const [counted, setCounted] = useState(null); // crew pay in the newest break-even plan, when it lists one
  useEffect(() => {
    let active = true;
    apiClient.getBreakEvenScenarios().then((list) => { if (active) setCounted(crewPayCounted(list[0])); }).catch(() => {});
    return () => { active = false; };
  }, []);
  const differs = only && counted !== null && Math.abs(counted - month) >= 1;
  return (
    <section className={`${cardClass} ${differs ? "!border-amber-400/50" : ""}`} data-testid="in-break-even">
      <h2 className="font-heading text-2xl">This crew in a month: {formatDollars(month)}</h2>
      <p className="mt-1 text-sm text-zinc-300">
        {differs
          ? <>Break-Even still counts <strong>{counted ? formatDollars(counted) : "nothing"}</strong> for your crew, so its plates a day are not right yet.</>
          : "A week of pay × 52 ÷ 12, before payroll taxes."}
      </p>
      {saved
        ? <Link to={`/break-even?crew=${encodeURIComponent(saved.location)}`} className={`${differs ? primaryButton : secondaryButton} mt-3`} data-testid="use-in-break-even">Use this in Break-Even</Link>
        : <p className="mt-2 text-sm text-zinc-400">Save this plan first, then you can use it in Break-Even.</p>}
    </section>
  );
};

const dateToday = () => new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });

const PrintSheet = ({ plan, read }) => (
  <section className="hidden break-words text-black print:block" data-testid="print-sheet">
    <h2 className="text-2xl font-bold">{plan.location.trim() || "Crew plan"}</h2>
    <p>Printed {dateToday()}</p>
    <table className="mt-3 w-full border-collapse text-left text-sm">
      <thead>
        <tr className="border-b-2 border-black">
          <th className="py-1 pr-2">Name</th><th className="pr-2">Pay an hour</th><th className="pr-2">Hours</th><th className="text-right">Week</th>
        </tr>
      </thead>
      {plan.crew.map((member, index) => {
        const week = read.people[index];
        return (
          <tbody key={member.id} className="break-inside-avoid border-b border-black">
            <tr className="font-bold">
              <td className="py-1 pr-2">{member.name || "No name yet"}</td>
              <td className="pr-2">{week.rateCents === null ? "Not entered" : formatWages(week.rateCents)}</td>
              <td className="pr-2">{formatDuration(week.minutes)}{week.overtimeMinutes > 0 && ` (${formatDuration(week.overtimeMinutes)} overtime)`}</td>
              <td className="text-right">{week.wages === null ? "No rate" : formatWages(week.wages)}</td>
            </tr>
            <tr>
              <td colSpan={4} className="pb-2">
                {DAYS.map((day, i) => <span key={day} className="mr-3 inline-block whitespace-nowrap">{day.slice(0, 3)} {formatDuration(week.daily[i])}</span>)}
              </td>
            </tr>
          </tbody>
        );
      })}
    </table>
    <p className="mt-3 text-lg font-bold">Week total: {formatDuration(read.totals.minutes)} hours, {formatWages(read.totals.wages)}</p>
    <p className="mt-2 text-sm">
      Estimate. Time and a half for hours over 40 in a week. Some states also count long days: check yours. Payroll taxes, tips and benefits are not included.
      {(read.unpaid > 0 || read.badHours > 0) && " Some boxes are not filled in correctly, so this total is not complete."}
    </p>
  </section>
);

function Editor({ plans, setPlans, open, setOpen }) {
  const { draftOwner } = useAuth();
  const [dialog, setDialog] = useState(null);
  const [tried, setTried] = useState(false);
  const [removing, setRemoving] = useState(false);
  const last = useRef(null);
  const addedId = useRef(null);
  const form = useRef(null);

  const refresh = useCallback(async () => {
    const next = await apiClient.getPayrollPlans();
    setPlans(next);
    return next;
  }, [setPlans]);
  // The same change here, for when the server did it but the list cannot be fetched again just now.
  const withPlan = (saved) => setPlans((now) => [saved, ...now.filter((item) => nameKey(item.location) !== nameKey(saved.location))]);

  const current = plans.find((item) => nameKey(item.location) === open && open !== NEW);
  const fetched = useRef(null); // { key, record }: what the server just answered, so opening it need not wait for it again
  const work = useSavedWork({
    key: draftKeyOf(open),
    load: async () => {
      const got = fetched.current;
      fetched.current = null;
      return got?.key === open ? got.record : (await refresh()).find((plan) => nameKey(plan.location) === open && open !== NEW) ?? null;
    },
    save: async (value, _options, { base }) => {
      const key = nameKey(value.location);
      const saved = await apiClient.savePayrollPlan(
        { location: value.location.trim(), crew_schedule: readCrew(value.crew).schedule },
        { base: baseFor({ base, same: key === open, replacing: plans.some((plan) => nameKey(plan.location) === key) }) },
      );
      if (saved?.schema_version !== PAYROLL_PLAN_VERSION) throw new Error("The save could not be confirmed. Your work is still here.");
      return saved;
    },
    fromSaved: restorePayrollDraft,
    initial: () => blankPlan(plans.length ? "" : "Main truck"),
    afterSave: async (saved) => {
      const key = nameKey(saved.location);
      await refresh().catch(() => withPlan(saved));
      // After the last wait: typing may have gone on until now.
      if (key !== open) {
        fetched.current = { key, record: saved };
        drafts.follow(draftOwner, draftKeyOf(open), draftKeyOf(key), saved.created_at, notKept);
      }
      if (key !== open && current) toast(`${current.location} is still saved too`, { description: "Delete it if you only meant to rename it." });
      setOpen(key);
    },
    onOther: (value) => setOpen(nameKey(value.location)),
  });
  const ready = work.status === "ready";
  if (ready) last.current = { value: work.value, key: open };
  const plan = last.current?.value;

  useEffect(() => setTried(false), [open]);
  // A new person's card comes into view with the name box ready.
  useEffect(() => {
    if (!addedId.current) return;
    const box = document.getElementById(`name-${addedId.current}`);
    if (!box) return;
    addedId.current = null;
    box.focus({ preventScroll: true });
    box.closest("fieldset").scrollIntoView({ block: "center", behavior: "smooth" });
  });

  if (work.status === "failed") {
    return (
      <div className="space-y-3">
        <p role="alert" className="text-red-300">Your saved crew plan could not be loaded. {work.error}</p>
        <button type="button" className={secondaryButton} onClick={work.retry}>Try again</button>
      </div>
    );
  }
  if (!plan) return <p role="status" className="min-h-screen">Loading your crew plan…</p>;

  const read = readCrew(plan.crew);
  const { totals } = read;
  const change = (update) => work.setValue((value) => ({ ...value, ...update(value) }));
  const changePerson = (id, update) => change((value) => ({ crew: value.crew.map((member) => (member.id === id ? { ...member, ...update(member) } : member)) }));

  const add = () => {
    const member = person();
    addedId.current = member.id;
    change((value) => ({ crew: [...value.crew, member] }));
  };
  const removePerson = (member, index) => {
    change((value) => ({ crew: value.crew.filter((item) => item.id !== member.id) }));
    undoToast(`Removed ${member.name.trim() || `person ${index + 1}`}`, () => change((value) => {
      const crew = [...value.crew];
      crew.splice(index, 0, member);
      return { crew };
    }));
  };

  const locationError = tried && !plan.location.trim() ? "Name the truck or location for this plan." : "";
  const otherWithName = plans.find((item) => nameKey(item.location) === nameKey(plan.location) && nameKey(item.location) !== open);

  const saveNow = () => {
    setDialog(null);
    work.save();
  };
  const submit = (event) => {
    event.preventDefault();
    if (!ready || busy) return;
    setTried(true);
    if (!plan.location.trim() || Object.keys(read.problems).length) {
      toast.error("Not saved yet", { description: "Fix the boxes marked in red." });
      setTimeout(() => {
        const bad = form.current?.querySelector("[aria-invalid=true]");
        bad?.focus({ preventScroll: true });
        bad?.scrollIntoView({ block: "center" });
      }, 0);
      return;
    }
    if (otherWithName) setDialog({ type: "replace", name: otherWithName.location });
    else saveNow();
  };

  // Put something in the "new plan" slot and go there. What was in it can be brought back.
  const startNew = (value) => {
    const before = drafts.read(draftOwner, draftKeyOf(NEW));
    if (value) drafts.write(draftOwner, draftKeyOf(NEW), value);
    drafts.flush();
    if (open === NEW) work.setValue(value ?? blankPlan());
    else setOpen(NEW);
    if (value && before && open !== NEW) {
      undoToast("Your unsaved new plan was set aside", () => {
        drafts.write(draftOwner, draftKeyOf(NEW), before);
        drafts.flush();
        setOpen(NEW);
        work.setValue(before);
      });
    }
  };
  const copy = () => startNew({ location: `${plan.location.trim()} copy`.slice(0, 120), crew: plan.crew.map((member) => ({ ...member, id: newId() })) });
  const busy = work.saving || removing; // the plan on screen stays there meanwhile
  const remove = async () => {
    setRemoving(true);
    try {
      await apiClient.deletePayrollPlan(current.id);
      const { location, crew_schedule } = current;
      // Its unsaved changes go with it, and come back with it.
      const draftKey = draftKeyOf(nameKey(location));
      const unsaved = drafts.read(draftOwner, draftKey);
      drafts.remove(draftOwner, draftKey);
      const rest = plans.filter((item) => item.id !== current.id);
      const next = await refresh().catch(() => { setPlans(rest); return rest; });
      fetched.current = { key: nameKey(next[0]?.location), record: next[0] ?? null };
      setOpen(nameKey(next[0]?.location));
      undoToast(`Deleted ${location}`, async () => {
        try {
          const back = await apiClient.savePayrollPlan({ location, crew_schedule });
          if (unsaved) drafts.write(draftOwner, draftKey, unsaved, undefined, back.created_at);
          await refresh().catch(() => withPlan(back));
          setOpen(nameKey(location));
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

  return (
    <>
      <div className="space-y-4 print:hidden">
        {plans.length > 0 && (
          <section className={cardClass}>
            <label htmlFor="plan-picker" className="mb-1 block text-sm font-medium text-zinc-200">Plan for which truck or location?</label>
            <select id="plan-picker" className={`${fieldClass} max-w-sm`} value={open} disabled={busy} onChange={(event) => setOpen(event.target.value)} data-testid="plan-picker">
              {plans.map((item) => <option key={item.id} value={nameKey(item.location)}>{item.location}</option>)}
              {open === NEW && <option value={NEW}>New plan (not saved)</option>}
            </select>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className={secondaryButton} disabled={open === NEW || busy} onClick={() => startNew()}><FilePlus2 className="h-4 w-4" aria-hidden="true" /> New</button>
              <button type="button" className={secondaryButton} disabled={!ready || busy} onClick={copy}><Copy className="h-4 w-4" aria-hidden="true" /> Copy</button>
              {current && <button type="button" className={secondaryButton} disabled={busy} onClick={remove}><Trash2 className="h-4 w-4" aria-hidden="true" /> Delete</button>}
            </div>
          </section>
        )}
        <SaveStatus work={work} />
      </div>

      <form ref={form} onSubmit={submit} noValidate className="space-y-6 print:hidden" key={last.current.key}>
        <TextBox id="location" label="Truck or location" placeholder="e.g. Downtown truck" maxLength={120} className="max-w-sm" value={plan.location} error={locationError} onChange={(location) => change(() => ({ location }))} />

        <section className={`${cardClass} sm:flex sm:items-start sm:gap-10`} data-testid="labor-cost-card" aria-label="Week total">
          <div>
            <p className="text-sm text-zinc-400">Crew pay a week</p>
            <p className="mt-1 font-mono text-3xl text-white" data-testid="week-pay">{formatWages(totals.wages)}</p>
          </div>
          <div className="mt-3 sm:mt-0">
            <p className="text-sm text-zinc-400">Hours this week</p>
            <p className="mt-1 font-mono text-3xl text-white">{formatDuration(totals.minutes)}</p>
          </div>
          <div className="mt-3 min-w-0 flex-1 space-y-1 text-sm sm:mt-0">
            {totals.overtimeMinutes > 0 && (
              <p className="text-amber-200">Includes {formatDuration(totals.overtimeMinutes)} overtime hours at time and a half ({formatWages(totals.overtimeExtra)} extra).</p>
            )}
            {(read.unpaid > 0 || read.badHours > 0) && (
              <p className="text-red-300" role="status">
                Not the full total: {[
                  read.badHours > 0 && `${read.badHours} hours ${read.badHours === 1 ? "box needs" : "boxes need"} fixing`,
                  read.unpaid > 0 && `${read.unpaid} ${read.unpaid === 1 ? "person has" : "people have"} hours but no hourly pay`,
                ].filter(Boolean).join(" and ")}.
              </p>
            )}
            <p className="text-zinc-400">
              <strong className="text-zinc-200">Payroll taxes are not included</strong>, nor tips or benefits. Overtime is an estimate: <a className="underline" href={OVERTIME_URL} target="_blank" rel="noreferrer">time and a half over 40 hours a week</a>. Some states also count long days. Check yours.
            </p>
            {plans.length > 1 && <p className="text-zinc-400">Each plan is counted on its own. If one person works on two trucks, their hours add up for overtime.</p>}
          </div>
        </section>

        <section data-testid="shift-management" aria-labelledby="crew-heading">
          <h2 id="crew-heading" className="font-heading text-2xl">Your crew this week</h2>
          <p className="mt-1 text-sm text-zinc-400">Type hours like 8, 8.5 or 8:30. Leave days off blank.</p>
          {plan.crew.length === 0 && <p className="mt-3 text-sm text-zinc-300">Add the first person to see what the week costs.</p>}
          <div className="mt-4 space-y-4">
            {plan.crew.map((member, index) => {
              const week = read.people[index];
              // An empty box is only pointed out after Save; a wrong one at once.
              const problem = (field, value) => (tried || String(value).trim() ? read.problems[`${member.id}:${field}`] : "");
              const who = member.name.trim() || `person ${index + 1}`;
              return (
                <fieldset key={member.id} className="smoke min-w-0 scroll-mt-24 rounded-xl p-4">
                  <legend className="sr-only">Person {index + 1}</legend>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <p className="min-w-0 break-words font-heading text-xl" aria-hidden="true">{who}</p>
                    {week.overtimeMinutes > 0 && <span className="ml-auto shrink-0 rounded bg-amber-400/15 px-2 py-1 text-xs font-bold text-amber-200" data-testid="overtime-mark">Over 40 hours</span>}
                    <button type="button" className="flex h-11 w-11 shrink-0 items-center justify-center text-zinc-400 hover:text-white" aria-label={`Remove ${who}`} onClick={() => removePerson(member, index)}>
                      <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <TextBox id={`name-${member.id}`} label="Name or nickname" maxLength={80} value={member.name} error={problem("name", member.name)} onChange={(name) => changePerson(member.id, () => ({ name }))} />
                    <TextBox id={`rate-${member.id}`} label="Pay an hour ($)" inputMode="decimal" maxLength={10} inputClass="font-mono" value={member.rate} error={problem("rate", member.rate)} onChange={(rate) => changePerson(member.id, () => ({ rate }))} />
                  </div>
                  <div className="mt-3 grid grid-cols-2 items-start gap-3 min-[360px]:grid-cols-3 sm:grid-cols-4 lg:grid-cols-7">
                    {DAYS.map((day, dayIndex) => (
                      <TextBox
                        key={day} id={`day-${member.id}-${dayIndex}`} label={<><span aria-hidden="true">{day.slice(0, 3)}</span><span className="sr-only">{day} hours</span></>}
                        maxLength={5} placeholder="0" inputClass="font-mono" value={member.hours[dayIndex]}
                        errorId={read.problems[`${member.id}:${dayIndex}`] ? `day-${member.id}-${dayIndex}-error` : undefined}
                        onChange={(value) => changePerson(member.id, (row) => ({ hours: row.hours.map((hours, i) => (i === dayIndex ? value : hours)) }))}
                      />
                    ))}
                  </div>
                  {DAYS.map((day, dayIndex) => read.problems[`${member.id}:${dayIndex}`] && (
                    <p key={day} id={`day-${member.id}-${dayIndex}-error`} className="mt-2 text-sm text-red-300">{day}: {read.problems[`${member.id}:${dayIndex}`]}</p>
                  ))}
                  {DAYS.map((day, dayIndex) => minutesHint(member.hours[dayIndex]) && (
                    <p key={day} className="mt-2 text-sm text-amber-200" data-testid="minutes-hint">{day}: {minutesHint(member.hours[dayIndex])}</p>
                  ))}
                  <p className="mt-3 break-words font-mono text-sm text-zinc-300" data-testid="person-total">
                    {formatDuration(week.minutes)} hours · {week.wages === null ? "add hourly pay" : formatWages(week.wages)}
                    {week.overtimeMinutes > 0 && ` · ${formatDuration(week.overtimeMinutes)} overtime${week.wages === null ? "" : `, ${formatWages(week.overtimeExtra)} extra`}`}
                  </p>
                </fieldset>
              );
            })}
          </div>
          <button type="button" onClick={add} className={`${secondaryButton} mt-4 w-full sm:w-auto`} disabled={!ready || plan.crew.length >= MAX_CREW_MEMBERS} data-testid="add-person-btn">
            <Plus className="h-4 w-4" aria-hidden="true" /> Add a person
          </button>
          {plan.crew.length >= MAX_CREW_MEMBERS && <p className="mt-2 text-sm text-zinc-400">A plan holds up to {MAX_CREW_MEMBERS} people.</p>}
        </section>

        <div className="flex flex-wrap gap-3">
          <button type="submit" className={primaryButton} disabled={!ready || busy} data-testid="save-payroll-btn">
            <Save className="h-4 w-4" aria-hidden="true" /> {work.saving ? "Saving…" : "Save plan"}
          </button>
          <button type="button" className={secondaryButton} disabled={!plan.crew.length} onClick={() => window.print()} data-testid="export-report-btn">
            <Printer className="h-4 w-4" aria-hidden="true" /> Print or save PDF
          </button>
        </div>
        {totals.wages > 0 && <InBreakEven month={monthlyPay(totals.wages)} saved={work.saved && !work.dirty ? current : null} only={plans.length < 2} />}
      </form>

      <PrintSheet plan={plan} read={read} />

      <Dialog
        open={dialog?.type === "replace"} onClose={() => setDialog(null)} title="Replace the other plan?"
        actions={<>
          <button type="button" className={secondaryButton} onClick={() => setDialog(null)} data-autofocus>Go back</button>
          <button type="button" className={primaryButton} onClick={saveNow}>Replace it</button>
        </>}
      >
        <p>You already have a saved plan for {dialog?.name}. Saving under that name replaces it.</p>
      </Dialog>
    </>
  );
}

export default function PayrollPlanning() {
  const { loading, draftOwner } = useAuth();
  const [plans, setPlans] = useState(null);
  const [open, setOpenState] = useState(NEW);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  const setOpen = useCallback((key) => {
    try { localStorage.setItem(OPEN_KEY, key); } catch { /* not remembered */ }
    setOpenState(key);
  }, []);

  // Which plan to show: the one open last time, else the newest.
  useEffect(() => {
    if (loading) return undefined;
    let active = true;
    setPlans(null);
    setError("");
    apiClient.getPayrollPlans()
      .then((found) => {
        if (!active) return;
        const remembered = rememberedOpen();
        const known = remembered === NEW || found.some((plan) => nameKey(plan.location) === remembered);
        setOpenState(known ? remembered : nameKey(found[0]?.location));
        setPlans(found);
      })
      .catch((loadError) => { if (active) setError(loadError.message); });
    return () => { active = false; };
  }, [loading, draftOwner, attempt]);

  return (
    <PageShell path="/payroll" wide intro="What your crew costs in a week.">
      {error ? (
        <div className="space-y-3">
          <p role="alert" className="text-red-300">Your saved crew plan could not be loaded. {error}</p>
          <button type="button" className={secondaryButton} onClick={() => setAttempt((count) => count + 1)}>Try again</button>
        </div>
      ) : plans === null
        ? <p role="status" className="min-h-screen">Loading your crew plan…</p>
        : <Editor key={draftOwner} plans={plans} setPlans={setPlans} open={open} setOpen={setOpen} />}
    </PageShell>
  );
}
