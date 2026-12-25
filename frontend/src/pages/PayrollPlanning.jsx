import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Printer, Save, X } from "lucide-react";
import SEO from "@/components/SEO";
import { useAuth } from "@/contexts/AuthContext";
import { apiClient } from "@/lib/api";
import {
  DAYS, MAX_CREW_MEMBERS, PAYROLL_PLAN_VERSION, formatDuration, formatWages,
  readCrewSchedule, restorePayrollDraft, summarizeCrew,
} from "@/lib/payrollPlan.mjs";

const fieldClass = "w-full rounded-lg border border-border-col bg-background-dark px-3 py-2 text-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary";
const secondaryButtonClass = "inline-flex items-center justify-center gap-2 rounded-lg border border-border-col px-4 py-2 text-sm font-semibold hover:bg-white/5 disabled:opacity-50";
const scope = "Base wages in USD. Excludes overtime premiums, tips, taxes, benefits, and compliance checks.";

function PayrollEditor() {
  const [location, setLocation] = useState("");
  const [crew, setCrew] = useState([]);
  const [loadState, setLoadState] = useState("loading");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const nextCrewId = useRef(0);

  useEffect(() => {
    let active = true;
    async function loadPlan() {
      try {
        const plan = await apiClient.getLatestPayrollPlan();
        if (!active) return;
        if (plan !== null) {
          const draft = restorePayrollDraft(plan);
          setLocation(draft.location);
          setCrew(draft.crew);
          nextCrewId.current = draft.crew.length;
        }
        setLoadState("ready");
      } catch (loadError) {
        if (active) setLoadState(loadError.status === 401 ? "signed-out" : "failed");
      }
    }
    loadPlan();
    return () => { active = false; };
  }, [loadAttempt]);

  const { schedule, error: crewError } = readCrewSchedule(crew);
  const totals = schedule && summarizeCrew(schedule);
  const memberTotals = schedule?.map((member) => summarizeCrew([member]));

  function editCrew(update) {
    setCrew(update);
    setError("");
    setStatus("");
  }

  function addCrewMember() {
    const member = { id: nextCrewId.current++, name: "", rate: "", hours: DAYS.map(() => "") };
    editCrew((current) => current.length < MAX_CREW_MEMBERS ? [...current, member] : current);
  }

  function updateCrewMember(id, update) {
    editCrew((current) => current.map((member) => member.id === id ? update(member) : member));
  }

  async function savePlan(event) {
    event.preventDefault();
    if (loadState !== "ready" || isSaving) return;
    if (!location.trim() || crewError) {
      setError(!location.trim() ? "Enter the truck or location for this plan." : crewError);
      return;
    }
    setError("");
    setStatus("");
    setIsSaving(true);
    try {
      const saved = await apiClient.savePayrollPlan({ location: location.trim(), crew_schedule: schedule });
      if (saved?.schema_version !== PAYROLL_PLAN_VERSION) throw new Error("Unexpected save response");
      setStatus("Plan saved.");
    } catch (saveError) {
      setError(saveError.status === 401
        ? "Your session expired. Sign in again to save your plan."
        : "The save could not be confirmed. Your edits are still here.");
    } finally {
      setIsSaving(false);
    }
  }

  if (loadState === "loading") return <p role="status">Loading your payroll plan…</p>;
  if (loadState === "signed-out") return <p><Link className="text-primary underline" to="/login">Sign in</Link> to open your payroll plan.</p>;
  if (loadState === "failed") {
    return (
      <div className="space-y-3">
        <p role="alert">Your saved payroll plan could not be loaded.</p>
        <button type="button" className={secondaryButtonClass} onClick={() => {
          setLoadState("loading");
          setLoadAttempt((attempt) => attempt + 1);
        }}>Try again</button>
      </div>
    );
  }

  return (
    <>
      <form onSubmit={savePlan} className="space-y-6 print:hidden">
        <fieldset disabled={isSaving} className="min-w-0 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <label className="block w-full max-w-sm text-sm font-semibold">
              Truck or location
              <input
                className={`${fieldClass} mt-2`} maxLength={120} value={location}
                onChange={(event) => { setLocation(event.target.value); setError(""); setStatus(""); }}
              />
            </label>
            <div className="flex flex-wrap gap-3">
              <button
                type="button" className={secondaryButtonClass} disabled={!totals || !location.trim()}
                onClick={() => window.print()} data-testid="export-report-btn"
              >
                <Printer size={16} aria-hidden="true" /> Print or save PDF
              </button>
              <button
                type="submit" className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-bold text-background-dark disabled:opacity-50"
                data-testid="save-payroll-btn"
              >
                <Save size={16} aria-hidden="true" /> {isSaving ? "Saving…" : "Save plan"}
              </button>
            </div>
          </div>

          {error && <p role="alert" className="text-primary">{error}</p>}
          <p role="status" className="text-slate-300 empty:hidden">{status}</p>
          <div className="grid gap-4 rounded-xl border border-border-col bg-surface p-5 sm:grid-cols-2">
            <div>
              <p className="text-sm text-slate-400">Hours this week</p>
              <p className="mt-1 font-mono text-xl">{totals ? formatDuration(totals.minutes) : "—"}</p>
            </div>
            <div data-testid="labor-cost-card">
              <p className="text-sm text-slate-400">Estimated base wages</p>
              <p className="mt-1 font-mono text-xl">{totals ? formatWages(totals.wages) : "—"}</p>
            </div>
          </div>

          <section data-testid="shift-management" aria-labelledby="crew-schedule-heading">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="crew-schedule-heading" className="font-heading text-2xl">Weekly crew schedule</h2>
              <button type="button" onClick={addCrewMember} className={secondaryButtonClass} disabled={crew.length >= MAX_CREW_MEMBERS}>
                <Plus size={16} aria-hidden="true" /> Add crew member
              </button>
            </div>
            <p className="mt-2 text-sm text-slate-400">Enter hours as H:MM, such as 8:30. Leave days off blank.</p>
            {crew.length >= MAX_CREW_MEMBERS && <p className="mt-2 text-sm text-slate-400">This plan has reached the 50-member limit.</p>}
            {crew.length === 0 && <p className="mt-4 text-sm text-slate-400">Add a crew member to start planning shifts.</p>}
            <div className="mt-4 space-y-4">
              {crew.map((member, index) => (
                <fieldset key={member.id} className="rounded-xl border border-border-col bg-surface p-4">
                  <legend className="px-2 font-semibold">Crew member {index + 1}</legend>
                  <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-3">
                    <label className="text-sm">
                      Name or nickname
                      <input
                        className={`${fieldClass} mt-1`} maxLength={80} value={member.name}
                        onChange={({ target: { value } }) => updateCrewMember(member.id, (row) => ({ ...row, name: value }))}
                      />
                    </label>
                    <label className="text-sm">
                      Hourly rate (USD)
                      <input
                        className={`${fieldClass} mt-1 font-mono`} inputMode="decimal" maxLength={7} value={member.rate}
                        onChange={({ target: { value } }) => updateCrewMember(member.id, (row) => ({ ...row, rate: value }))}
                      />
                    </label>
                    <button type="button" className={secondaryButtonClass} aria-label={`Remove crew member ${index + 1}`}
                      onClick={() => editCrew((current) => current.filter((row) => row.id !== member.id))}>
                      <X size={16} aria-hidden="true" />
                    </button>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
                    {DAYS.map((day, dayIndex) => (
                      <label key={day} className="text-sm">
                        {day}
                        <input
                          className={`${fieldClass} mt-1 font-mono`} maxLength={5} value={member.hours[dayIndex]}
                          onChange={({ target: { value } }) => updateCrewMember(member.id, (row) => ({
                            ...row, hours: row.hours.map((hours, i) => i === dayIndex ? value : hours),
                          }))}
                        />
                      </label>
                    ))}
                  </div>
                  {memberTotals && (
                    <p className="mt-3 break-words font-mono text-sm text-slate-300">
                      {formatDuration(memberTotals[index].minutes)} hours · {formatWages(memberTotals[index].wages)} base wages
                    </p>
                  )}
                </fieldset>
              ))}
            </div>
          </section>
        </fieldset>
      </form>
      {totals && (
        <section className="hidden break-words text-black print:block">
          <p className="text-xl font-bold">{location.trim()}</p>
          <p className="mt-2">Weekly total {formatDuration(totals.minutes)} hours · {formatWages(totals.wages)} base wages</p>
          {schedule.map((member, index) => {
            const subtotal = memberTotals[index];
            return (
              <div key={crew[index].id} className="break-inside-avoid border-b border-black py-3">
                <p><strong>{member.name}</strong> · {formatWages(member.hourly_rate_cents)}/hour · {formatDuration(subtotal.minutes)} hours · {formatWages(subtotal.wages)}</p>
                <p>{DAYS.map((day, i) => `${day.slice(0, 3)} ${formatDuration(member.daily_minutes[i])}`).join(" · ")}</p>
              </div>
            );
          })}
        </section>
      )}
    </>
  );
}

export default function PayrollPlanning() {
  const { loading, user } = useAuth();
  return (
    <main className="min-h-screen bg-background-dark font-body text-slate-100 print:bg-white print:text-black">
      <SEO title="Payroll Planning & Scheduling"
        description="Plan weekly crew hours and estimate straight-time base wages." url="/payroll" />
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8">
        <nav aria-label="Payroll navigation" className="mb-6 flex gap-5 text-sm text-slate-400 print:hidden">
          <Link to="/dashboard" className="hover:text-white">Dashboard</Link>
          <Link to="/crew-quarters" className="hover:text-white">Crew Quarters</Link>
        </nav>
        <header className="mb-6">
          <h1 className="font-heading text-4xl uppercase">Payroll Planning</h1>
          <p className="mt-2 text-sm text-slate-400 print:text-black">{scope}</p>
        </header>
        {loading ? <p role="status">Checking your session…</p> : user
          ? <PayrollEditor key={user.user_id} />
          : <p><Link className="text-primary underline" to="/login">Sign in</Link> to open your payroll plan.</p>}
      </div>
    </main>
  );
}
