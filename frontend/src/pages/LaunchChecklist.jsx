import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Check } from "lucide-react";
import PageShell, { cardClass, fieldClass, secondaryButton } from "@/components/PageShell";
import { useAuth } from "@/contexts/AuthContext";
import useOnReturn from "@/hooks/useOnReturn";
import { toolByPath } from "@/config/tools";
import { apiClient } from "@/lib/api";
import { LAUNCH_PHASES, createChecklistSaver, daysUntil, launchProgress, toolProgress } from "@/lib/launchChecklist.mjs";
import { notSavedToast } from "@/lib/savedToast";
import { dateProblem, localDate } from "@/lib/permits.mjs";

const countdown = (days) => {
  if (days === null) return "Pick an opening date when you have one.";
  if (days < 0) return "Your opening date has passed. Pick a new one if it moved.";
  if (days === 0) return "Opening day is today.";
  return days === 1 ? "1 day to go" : `${days} days to go`;
};

// One saver for the whole app, so a save still on its way is finished before the list is read again.
const saver = createChecklistSaver((change) => apiClient.changeLaunchChecklist(change));

// An opening date may be up to a year back.
const earliestOpening = (today) => `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`;

/** Saves once the date is whole and sensible, not on every key. */
const OpeningDate = ({ value, onSave, saved }) => {
  const [text, setText] = useState(value);
  const [error, setError] = useState("");
  const pending = useRef(null);
  const timer = useRef(null);
  const save = useRef(onSave);
  save.current = onSave;
  const today = localDate();

  useEffect(() => setText(value), [value]);

  const commit = useCallback(() => {
    clearTimeout(timer.current);
    if (pending.current === null) return;
    const next = pending.current;
    pending.current = null;
    save.current(next);
  }, []);

  useEffect(() => {
    const leaving = () => { commit(); saver.leave(); };
    window.addEventListener("pagehide", leaving);
    return () => {
      window.removeEventListener("pagehide", leaving);
      commit();
    };
  }, [commit]);

  const change = (event) => {
    const next = event.target.value;
    setText(next);
    setError("");
    clearTimeout(timer.current);
    pending.current = null;
    if (event.target.validity.badInput || dateProblem(next, today, earliestOpening(today))) return;
    pending.current = next;
    timer.current = setTimeout(commit, 600);
  };

  return (
    <div>
      <label className="block text-sm text-zinc-300">
        Opening date
        <input
          type="date" className={`${fieldClass} mt-1`} value={text} min={earliestOpening(today)} onChange={change}
          onBlur={() => { setError(dateProblem(text, today, earliestOpening(today))); commit(); }}
          aria-invalid={Boolean(error)} data-testid="launch-date"
        />
      </label>
      {error && <p role="alert" className="mt-1 max-w-xs text-sm text-red-300">{error} Not saved.</p>}
      {saved && !error && <SavedMark className="mt-1 block" />}
    </div>
  );
};

const SavedMark = ({ className = "" }) => <span role="status" className={`text-sm font-semibold text-emerald-300 ${className}`} data-testid="saved-mark">Saved</span>;

const LaunchChecklist = () => {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const userId = user?.user_id;
  const [plan, setPlan] = useState(null);
  const [summary, setSummary] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [savedId, setSavedId] = useState(null); // the step just saved, or "date"

  useEffect(() => {
    if (loading) return undefined;
    let current = true;
    setLoadError("");
    saver.settled()
      .then(() => apiClient.getLaunchChecklist())
      .then((saved) => {
        if (!current) return;
        saver.loaded(saved);
        setPlan(saver.shown());
      })
      .catch((error) => { if (current) setLoadError(error.message); });
    // The lines beside the steps are extra: the list works without them.
    apiClient.getSummary().then((result) => { if (current) setSummary(result); }).catch(() => {});
    return () => { current = false; };
  }, [loading, userId, attempt]);

  // Back from another phone, tab or app: show what was checked off there.
  useOnReturn(() => {
    if (!plan) return;
    saver.settled().then(() => apiClient.getLaunchChecklist()).then((saved) => {
      saver.loaded(saved);
      setPlan(saver.shown());
    }).catch(() => {});
    apiClient.getSummary().then(setSummary).catch(() => {});
  });

  const save = async (id, change) => {
    setSavedId(null);
    const saving = saver.change(change);
    setPlan(saver.shown());
    const error = await saving;
    setPlan(saver.shown());
    if (!error) setSavedId(id);
    else notSavedToast(error, { title: "Not saved, so it was put back", path: "/launch-checklist", navigate, id: "checklist" });
  };
  const toggle = (id) => save(id, plan.done.includes(id) ? { uncheck: [id] } : { check: [id] });

  const today = localDate();
  const progress = plan && launchProgress(plan.done);
  const shows = toolProgress(summary, today);

  return (
    <PageShell path="/launch-checklist" intro="Work through these before you open. Each tick saves by itself. Nothing here is an approval." wide>
      {loadError && (
        <div className={cardClass}>
          <p role="alert" className="mb-3 text-red-300">Your checklist could not be loaded. {loadError}</p>
          <button type="button" className={secondaryButton} onClick={() => setAttempt((count) => count + 1)}>Try again</button>
        </div>
      )}
      {!plan && !loadError && <p role="status" className="text-zinc-400">Loading your checklist…</p>}
      {plan && (
        <>
          <section className={`${cardClass} grid items-end gap-5 sm:grid-cols-[1fr_auto]`}>
            <div>
              <h2 className="font-heading text-3xl">{progress.done} of {progress.total} done</h2>
              <p className="text-sm text-zinc-300">{progress.total - progress.done} left. <span data-testid="launch-countdown">{countdown(daysUntil(plan.launch_date, today))}</span></p>
              <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-black/40" role="progressbar" aria-label="Launch steps done" aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.done}>
                <div className="h-full rounded-full bg-[#EC5B13] transition-all" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
              </div>
            </div>
            <OpeningDate value={plan.launch_date || ""} onSave={(date) => save("date", { launch_date: date || null })} saved={savedId === "date"} />
          </section>
          <div className="grid gap-5 lg:grid-cols-3">
            {LAUNCH_PHASES.map((phase) => {
              const finished = phase.items.every((item) => plan.done.includes(item.id));
              return (
                <section key={phase.id} className={cardClass} data-testid={`phase-${phase.id}`}>
                  <div className="mb-3 flex items-start justify-between gap-3">
                    <div>
                      <h2 className="font-heading text-2xl">{phase.title}</h2>
                      <p className="text-sm text-[#F4793B]">{phase.when}</p>
                    </div>
                    {finished && <span className="flex items-center gap-1 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300"><Check className="h-3.5 w-3.5" /> Done</span>}
                  </div>
                  <ul>
                    {phase.items.map((item) => (
                      <li key={item.id} className="border-t border-white/10 py-1">
                        <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-sm">
                          <input type="checkbox" className="h-6 w-6 shrink-0 accent-[#EC5B13]" checked={plan.done.includes(item.id)} onChange={() => toggle(item.id)} data-testid={`step-${item.id}`} />
                          <span className={plan.done.includes(item.id) ? "text-zinc-400 line-through" : "text-zinc-100"}>{item.label}</span>
                          {savedId === item.id && <SavedMark className="ml-auto" />}
                        </label>
                        {item.to && (
                          <div className="ml-9">
                            {shows[item.to] && <p className="text-sm text-zinc-300" data-testid={`shows-${item.id}`}>{shows[item.to]}</p>}
                            <Link to={item.to} className="inline-flex items-center text-sm font-semibold text-[#F4793B] underline">Open {toolByPath(item.to).name}</Link>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        </>
      )}
    </PageShell>
  );
};

export default LaunchChecklist;
