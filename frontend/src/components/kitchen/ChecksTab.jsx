import { AlertTriangle, CheckCircle, Circle } from "lucide-react";

const Check = ({ check, onShow }) => (
  <li className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-3" data-testid={`check-${check.id}`}>
    {check.level === "fix"
      ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
      : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" aria-hidden="true" />}
    <p className="min-w-0 flex-1 text-sm leading-snug text-zinc-100">{check.text}</p>
    {(check.pieceId || check.add) && (
      <button type="button" onClick={() => onShow(check)} aria-label={`Show me: ${check.text}`} className="-my-1 shrink-0 self-center rounded-lg border border-white/20 px-2 text-xs font-bold text-[#F4793B]">Show me</button>
    )}
  </li>
);

/** What is wrong and why, then what a working kitchen still needs. */
const ChecksTab = ({ checks, onShow }) => {
  const problems = checks.filter((check) => check.level === "fix");
  const think = checks.filter((check) => check.level === "think");
  return (
    <div className="space-y-4">
      <section>
        <h2 className="font-heading text-xl text-white">{problems.length ? `${problems.length} to fix` : "Nothing to fix"}</h2>
        {!problems.length && <p className="mt-1 flex items-center gap-2 text-sm text-emerald-300"><CheckCircle className="h-4 w-4" aria-hidden="true" /> Everything we check on this plan looks fine.</p>}
        <ul className="mt-2 space-y-2">{problems.map((check) => <Check key={check.id} check={check} onShow={onShow} />)}</ul>
      </section>
      {think.length > 0 && (
        <section>
          <h2 className="font-heading text-xl text-white">Still to think about</h2>
          <ul className="mt-2 space-y-2">{think.map((check) => <Check key={check.id} check={check} onShow={onShow} />)}</ul>
        </section>
      )}
      <p className="text-xs text-zinc-400">Not checked here: gas, power, weight and your local rules. Ask your health and fire inspectors before you buy.</p>
    </div>
  );
};

export default ChecksTab;
