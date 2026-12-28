import { Link } from "react-router-dom";
import { ArrowRight, Check, ChevronRight } from "lucide-react";
import PageShell, { cardClass, secondaryButton } from "@/components/PageShell";
import PaintedVehicle from "@/components/PaintedVehicle";
import { useSummary } from "@/components/useSummary";
import { useAuth } from "@/contexts/AuthContext";
import { getPaintById, paintLayerFor } from "@/config/paintCatalog";
import { SECTIONS } from "@/config/tools";
import { vehicleById } from "@/config/vehicles";
import { localDate } from "@/lib/permits.mjs";
import { planSteps } from "@/lib/planSteps.mjs";

const YourTruck = ({ design }) => {
  const paint = getPaintById(design.paint_id);
  const name = design.name?.trim() || "Your truck";
  return (
    <Link to="/paint-shop" className="smoke flex items-center gap-3 overflow-hidden rounded-2xl p-3" data-testid="home-truck">
      <PaintedVehicle photo={vehicleById[design.vehicle].photo} layer={paintLayerFor(design.vehicle)} hex={paint.hex} alt={`${name} in ${paint.name}`} className="w-1/2 max-w-[260px] shrink-0 rounded-lg" />
      <span className="min-w-0">
        <span className="font-heading block break-words text-2xl leading-tight text-white">{name}</span>
        <span className="block text-sm text-zinc-400">{paint.name}</span>
      </span>
    </Link>
  );
};

// Opened from an iPhone's home screen, the app keeps its own storage, apart from Safari's.
const onHomeScreen = navigator.standalone === true;

const SavedWhere = ({ empty }) => {
  const { user, loading, service, authError, logout } = useAuth();
  if (loading || authError) return null;
  if (user) {
    return (
      <p className="flex flex-wrap items-center justify-between gap-2 text-sm text-zinc-400" data-testid="saved-where">
        <span className="min-w-0 break-words">Signed in as {user.name || user.email}. Your work is saved in your account.</span>
        <button type="button" onClick={logout} className={secondaryButton} data-testid="logout-btn">Sign out</button>
      </p>
    );
  }
  return (
    <div className="text-sm text-zinc-400" data-testid="saved-where">
      <p>
        <strong className="font-semibold text-zinc-200">Your work is saved on this device.</strong>{" "}
        {onHomeScreen ? "Deleting this app from your home screen erases it." : "Clearing your browser erases it, and an iPhone may erase it after about a week without a visit."}
      </p>
      {onHomeScreen && empty && (
        <p>
          Did you start in Safari? That work is still there. Open Account in Safari, tap Download a copy, then restore it on the{" "}
          <Link to="/account" className="inline-flex items-center font-semibold text-[#F4793B] underline">Account screen</Link> here.
        </p>
      )}
      {service?.accounts && (
        <p>
          <Link to="/login?next=%2Fdashboard" className="inline-flex items-center font-semibold text-[#F4793B] underline">Make a free account to keep it everywhere</Link>
        </p>
      )}
    </div>
  );
};

const Dashboard = () => {
  const summary = useSummary();
  const steps = planSteps(summary, localDate());
  const done = steps.filter((step) => step.done).length;
  const next = steps.find((step) => !step.done);
  const loading = summary === undefined;

  return (
    <PageShell title="Home" heading="Your food truck plan" path="/dashboard" intro={loading ? "Looking for your saved work…" : `${done} of ${steps.length} steps done.`}>
      <div className="space-y-5" data-testid="dashboard">
        {loading ? (
          <div className="h-[76px] animate-pulse rounded-2xl bg-white/[0.06]" role="status" aria-label="Loading your plan" />
        ) : (
          <Link to={next ? next.path : "/launch-checklist"} className="flex min-h-[76px] items-center justify-between gap-3 rounded-2xl bg-[#EC5B13] px-5 py-3 text-[#0D0D0D] hover:bg-[#F2742F]" data-testid="next-step">
            <span>
              <span className="block text-sm font-semibold">{next ? (done ? "Next step" : "Start here") : "All 8 steps done"}</span>
              <span className="font-heading block text-2xl leading-tight">{next ? next.title : "Open your launch checklist"}</span>
            </span>
            <ArrowRight className="h-6 w-6 shrink-0" aria-hidden="true" />
          </Link>
        )}

        <SavedWhere empty={!loading && !Object.values(summary || {}).some(Boolean)} />

        {vehicleById[summary?.design?.vehicle] && <YourTruck design={summary.design} />}

        <section aria-labelledby="plan-heading">
          <h2 id="plan-heading" className="sr-only">Your steps</h2>
          <ol className="smoke divide-y divide-white/10 overflow-hidden rounded-2xl" data-testid="plan-steps">
            {steps.map((step, index) => (
              <li key={step.id}>
                <Link to={step.path} className="flex min-h-[60px] items-center gap-3 px-4 py-2 hover:bg-white/5" data-testid={`step-${step.id}`} data-done={step.done}>
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold ${step.done ? "bg-emerald-500/20 text-emerald-300" : "border border-white/25 text-zinc-300"}`}>
                    {step.done ? <Check className="h-4 w-4" aria-label="Done" /> : index + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-white">{step.title}</span>
                    {step.result && <span className="block break-words text-sm text-zinc-400">{step.result}</span>}
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-zinc-500" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="tools-heading">
          <h2 id="tools-heading" className="font-heading mb-3 text-2xl">All tools</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {SECTIONS.map(({ id, path, label, title, icon: Icon }) => (
              <Link key={id} to={path} className={`${cardClass} !p-4 hover:border-[#EC5B13]/40`} data-testid={`section-${id}`}>
                <Icon className="mb-2 h-5 w-5 text-[#F4793B]" aria-hidden="true" />
                <span className="font-heading block text-xl text-white">{label}</span>
                <span className="block text-sm text-zinc-400">{title}</span>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </PageShell>
  );
};

export default Dashboard;
