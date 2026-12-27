import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Check } from "lucide-react";
import { toast } from "sonner";
import PageShell, { cardClass, fieldClass, primaryButton } from "@/components/PageShell";
import { useAuth } from "@/contexts/AuthContext";
import { apiClient } from "@/lib/api";
import { LAUNCH_PHASES, daysUntil, launchProgress } from "@/lib/launchChecklist.mjs";
import { localDate } from "@/lib/permits.mjs";

const countdown = (days) => {
  if (days === null) return "Pick an opening date when you have one.";
  if (days < 0) return "Your opening date has passed. Pick a new one if it moved.";
  if (days === 0) return "Opening day is today.";
  return days === 1 ? "1 day to go" : `${days} days to go`;
};

const LaunchChecklist = () => {
  const { user, loading: checkingSession } = useAuth();
  const [plan, setPlan] = useState(null);
  const [loadError, setLoadError] = useState("");
  const saves = useRef(Promise.resolve());

  useEffect(() => {
    if (!user) return;
    apiClient.getLaunchChecklist().then(setPlan).catch((error) => setLoadError(error.message));
  }, [user]);

  // Saves run one after another, so a quick second tap can never be overwritten by the first.
  const save = (next) => {
    setPlan(next);
    saves.current = saves.current
      .then(() => apiClient.saveLaunchChecklist(next))
      .catch(async (error) => {
        toast.error("Not saved", { description: error.message });
        // Show what is really saved, not what we hoped was saved.
        await apiClient.getLaunchChecklist().then(setPlan).catch(() => {});
      });
  };
  const toggle = (id) => save({ ...plan, done: plan.done.includes(id) ? plan.done.filter((item) => item !== id) : [...plan.done, id] });

  const progress = plan && launchProgress(plan.done);
  return (
    <PageShell title="Launch Checklist" path="/launch-checklist" intro="Work through these before you open. You check them off yourself, and nothing here is an approval." wide>
      {!checkingSession && !user && (
        <section className={cardClass}>
          <p className="mb-4 text-zinc-300">Sign in to keep your checklist.</p>
          <Link to="/login" className={primaryButton}>Sign in</Link>
        </section>
      )}
      {loadError && <p role="alert" className="text-red-400">{loadError}</p>}
      {plan && (
        <>
          <section className={`${cardClass} grid items-end gap-5 sm:grid-cols-[1fr_auto]`}>
            <div>
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="font-heading text-2xl">{progress.done} of {progress.total} done</h2>
                <span className="text-sm text-zinc-300" data-testid="launch-countdown">{countdown(daysUntil(plan.launch_date, localDate()))}</span>
              </div>
              <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-black/40" role="progressbar" aria-label="Launch steps done" aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.done}>
                <div className="h-full rounded-full bg-[#EC5B13] transition-all" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
              </div>
            </div>
            <label className="text-sm text-zinc-300">
              Opening date
              <input type="date" className={`${fieldClass} mt-1`} value={plan.launch_date || ""} onChange={(event) => save({ ...plan, launch_date: event.target.value || null })} data-testid="launch-date" />
            </label>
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
                          <input type="checkbox" className="h-5 w-5 shrink-0 accent-[#EC5B13]" checked={plan.done.includes(item.id)} onChange={() => toggle(item.id)} data-testid={`step-${item.id}`} />
                          <span className={plan.done.includes(item.id) ? "text-zinc-400 line-through" : "text-zinc-100"}>{item.label}</span>
                        </label>
                        {item.to && <Link to={item.to} className="ml-8 inline-block text-sm text-[#F4793B] underline">Open the tool<span className="sr-only"> for: {item.label}</span></Link>}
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
