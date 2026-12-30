import React, { useEffect, useRef, useState } from "react";
import { CircleAlert, CircleCheck, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import PageShell, { cardClass, primaryButton, secondaryButton } from "@/components/PageShell";
import Dialog from "@/components/Dialog";
import { useAuth } from "@/contexts/AuthContext";
import { apiClient } from "@/lib/api";
import { createPdf } from "@/lib/pdf/base";
import { DAY_ORDER, DAY_SCENARIOS, DAY_STAGES, RESULTS, choiceOf, savedAnswers, tally } from "@/lib/dayOne.mjs";

const LOOK = {
  best: { icon: CircleCheck, box: "border-emerald-400/50 bg-emerald-500/10", word: "text-emerald-300" },
  ok: { icon: CircleAlert, box: "border-amber-400/50 bg-amber-500/10", word: "text-amber-200" },
  risky: { icon: TriangleAlert, box: "border-red-400/50 bg-red-500/10", word: "text-red-300" },
};

const ResultWord = ({ result, className = "" }) => {
  const { icon: Icon, word } = LOOK[result];
  return (
    <span className={`flex items-center gap-2 font-bold ${word} ${className}`}>
      <Icon className="h-5 w-5 shrink-0" aria-hidden="true" /> {RESULTS[result]}
    </span>
  );
};

const stageOf = (id) => DAY_STAGES.find((stage) => stage.scenarios.includes(id));

const DayOneSimulator = () => {
  const { user, loading } = useAuth();
  const userId = user?.user_id;
  const [status, setStatus] = useState("loading");
  const [attempt, setAttempt] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [answers, setAnswers] = useState({}); // first answer to each question
  const [view, setView] = useState(DAY_ORDER[0]); // a scenario id, or "finish"
  const [open, setOpen] = useState(null); // the answer whose result is showing
  const [confirming, setConfirming] = useState(false);
  const result = useRef(null);
  const heading = useRef(null);
  const moved = useRef(false);
  const saves = useRef(Promise.resolve()); // one after another, so starting over cannot be overtaken

  useEffect(() => {
    if (loading) return undefined;
    let current = true;
    setStatus("loading");
    saves.current
      .then(() => apiClient.getSimulationProgress())
      .then((records) => {
        if (!current) return;
        const saved = savedAnswers(records);
        const next = tally(saved).left[0];
        setAnswers(saved);
        setView(next || "finish");
        setOpen(saved[next] || null);
        setStatus("ready");
      })
      .catch((error) => {
        if (!current) return;
        setLoadError(error.device ? error.message : "Check your connection.");
        setStatus("failed");
      });
    return () => { current = false; };
  }, [loading, userId, attempt]);

  // Next, Previous and the lists go to the top of the new question.
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [view]);

  // What happens next must be in view as soon as an answer is tapped.
  const tapped = useRef(false);
  useEffect(() => {
    if (!tapped.current) return;
    tapped.current = false;
    result.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [open]);

  const go = (next) => {
    moved.current = true;
    setView(next);
    setOpen(answers[next] || null);
  };

  const store = (scenarioId, choiceId, count) => {
    saves.current = saves.current.then(() => apiClient.saveSimulationProgress({
      scenario_id: scenarioId,
      selected_answer: choiceId,
      is_correct: choiceOf(scenarioId, choiceId).result === "best",
      progress_percent: Math.round((count / DAY_ORDER.length) * 100),
    })).catch((error) => {
      toast.error("Your answer was not saved", {
        description: error.message, duration: 12000, action: { label: "Try again", onClick: () => store(scenarioId, choiceId, count) },
      });
    });
  };

  const choose = (choiceId) => {
    tapped.current = true;
    setOpen(choiceId);
    if (answers[view]) return; // only the first answer counts
    const next = { ...answers, [view]: choiceId };
    setAnswers(next);
    store(view, choiceId, tally(next).answered);
  };

  const startOver = async () => {
    setConfirming(false);
    try {
      await saves.current;
      await apiClient.clearSimulationProgress();
    } catch (error) {
      toast.error("Not cleared", { description: error.message });
      return;
    }
    setAnswers({});
    setOpen(null);
    moved.current = true;
    setView(DAY_ORDER[0]);
  };

  const print = async () => {
    try {
      const doc = await createPdf({ title: "Do this before opening day", subtitle: "From Day One Practice" });
      doc.list(DAY_ORDER.map((id) => DAY_SCENARIOS[id].lesson), { numbered: true }).save("before-opening-day");
    } catch (error) {
      toast.error("The list was not made", { description: error.message });
    }
  };

  const score = tally(answers);
  const scenario = DAY_SCENARIOS[view];
  const index = DAY_ORDER.indexOf(view);
  const stage = stageOf(view);
  const first = answers[view];

  return (
    <PageShell path="/day-one" intro="Things that go wrong on a first day. Tap what you would do.">
      {status === "loading" && <p role="status" className="text-zinc-400">Loading your practice…</p>}
      {status === "failed" && (
        <div className={cardClass}>
          <p role="alert" className="mb-3 text-red-300">Your saved answers could not be loaded. {loadError}</p>
          <button type="button" className={secondaryButton} onClick={() => setAttempt((count) => count + 1)}>Try again</button>
        </div>
      )}

      {status === "ready" && (
        <>
          <nav aria-label="Parts of the day" className="grid grid-cols-3 gap-2" data-testid="stages">
            {DAY_STAGES.map((part) => {
              const done = part.scenarios.filter((id) => answers[id]).length;
              const here = stage?.id === part.id;
              return (
                <button
                  key={part.id} type="button" aria-current={here ? "step" : undefined}
                  onClick={() => go(part.scenarios.find((id) => !answers[id]) || part.scenarios[0])}
                  className={`flex min-w-0 flex-col justify-between gap-1 rounded-lg border px-2 py-2 text-left ${here ? "border-[#EC5B13] bg-[#EC5B13]/10" : "border-white/15 hover:bg-white/5"}`}
                >
                  <span className="text-xs font-semibold leading-tight">{part.name}</span>
                  <span className="text-xs text-zinc-300">{done} of {part.scenarios.length}</span>
                  <span className="block h-1.5 overflow-hidden rounded-full bg-black/50" aria-hidden="true">
                    <span className="block h-full bg-[#EC5B13]" style={{ width: `${(done / part.scenarios.length) * 100}%` }} />
                  </span>
                </button>
              );
            })}
          </nav>

          {scenario && (
            <section className={`${cardClass} !mt-3`} data-testid="scenario-card">
              <p className="text-sm text-[#F4793B]">Question {index + 1} of {DAY_ORDER.length}</p>
              <h2 ref={heading} tabIndex={-1} className="font-heading text-3xl leading-tight outline-none">{scenario.title}</h2>
              <p className="mt-2 text-zinc-200">{scenario.setup}</p>
              <ul className="mt-4 space-y-3">
                {scenario.choices.map((choice) => {
                  const shown = open === choice.id;
                  return (
                    <li key={choice.id}>
                      <button
                        type="button" onClick={() => choose(choice.id)} aria-pressed={shown} data-testid={`option-${choice.id}`}
                        className={`flex w-full items-start gap-3 rounded-lg border-2 p-3 text-left ${shown ? "border-[#EC5B13] bg-[#EC5B13]/10" : "border-white/15 bg-black/30 hover:border-[#EC5B13]/60"}`}
                      >
                        <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold ${shown ? "bg-[#EC5B13] text-[#0D0D0D]" : "border-2 border-white/25"}`}>{choice.id}</span>
                        <span className="min-w-0">
                          <span className="block font-medium">{choice.text}</span>
                          {first === choice.id && <span className="mt-1 block text-xs font-semibold text-zinc-300">Your first answer (the one that counts)</span>}
                          {first && first !== choice.id && choice.result === "best" && !shown && <span className="mt-1 block text-xs font-semibold text-emerald-300">This was the best move</span>}
                        </span>
                      </button>
                      {shown && (
                        <div ref={result} className={`mt-2 rounded-lg border p-4 ${LOOK[choice.result].box}`} data-testid="feedback-panel">
                          <div role="status">
                            <ResultWord result={choice.result} />
                            <p className="mt-2">{choice.outcome}</p>
                          </div>
                          <p className="mt-3 border-t border-white/15 pt-3 text-sm"><strong>Before opening day:</strong> {scenario.lesson}</p>
                          <button
                            type="button" className={`${primaryButton} mt-3 w-full`} data-testid="next-btn"
                            onClick={() => go(DAY_ORDER[index + 1] || "finish")}
                          >
                            {index + 1 < DAY_ORDER.length ? "Next question" : "See how you did"}
                          </button>
                          <p className="mt-2 text-sm text-zinc-300">Tap another answer to see where it leads.</p>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
              <div className="mt-5 flex flex-wrap justify-between gap-3">
                <button type="button" className={secondaryButton} disabled={index === 0} onClick={() => go(DAY_ORDER[index - 1])}>Previous</button>
                {score.left.length === 0
                  ? <button type="button" className={secondaryButton} onClick={() => go("finish")}>See how you did</button>
                  : index + 1 < DAY_ORDER.length && !open && <button type="button" className={secondaryButton} onClick={() => go(DAY_ORDER[index + 1])}>Skip</button>}
              </div>
            </section>
          )}

          {view === "finish" && (
            <div className="space-y-6" data-testid="finish-screen">
              <section className={cardClass}>
                <h2 ref={heading} tabIndex={-1} className="font-heading text-3xl outline-none">{score.best} of {score.total} best moves</h2>
                <p className="text-zinc-300">Counted on your first answer to each question.</p>
                {score.left.length > 0 && (
                  <button type="button" className={`${primaryButton} mt-3`} onClick={() => go(score.left[0])}>
                    Answer the {score.left.length} left
                  </button>
                )}
              </section>
              {score.again.length > 0 && (
                <section className={cardClass}>
                  <h2 className="mb-3 font-heading text-2xl">Practice these again</h2>
                  <ul className="space-y-2">
                    {score.again.map((id) => (
                      <li key={id}>
                        <button type="button" onClick={() => go(id)} className="w-full rounded-lg border border-white/15 p-3 text-left hover:bg-white/5">
                          <span className="block font-semibold">{DAY_SCENARIOS[id].title}</span>
                          <ResultWord result={choiceOf(id, answers[id]).result} className="text-sm" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              <section className={cardClass}>
                <h2 className="mb-3 font-heading text-2xl">Do this before opening day</h2>
                <ol className="list-decimal space-y-2 pl-6">
                  {DAY_ORDER.map((id) => <li key={id}>{DAY_SCENARIOS[id].lesson}</li>)}
                </ol>
                <button type="button" className={`${secondaryButton} mt-4`} onClick={print}>Save as PDF to print</button>
              </section>
            </div>
          )}

          {score.answered > 0 && (
            <button type="button" className={secondaryButton} onClick={() => setConfirming(true)} data-testid="restart-btn">Start over</button>
          )}
        </>
      )}

      <Dialog
        open={confirming} onClose={() => setConfirming(false)} title="Start over?"
        actions={(
          <>
            <button type="button" className={secondaryButton} onClick={() => setConfirming(false)} data-autofocus>Keep my answers</button>
            <button type="button" className={primaryButton} onClick={startOver} data-testid="confirm-restart">Clear and start over</button>
          </>
        )}
      >
        <p>Your saved answers will be erased. This cannot be undone.</p>
      </Dialog>
    </PageShell>
  );
};

export default DayOneSimulator;
