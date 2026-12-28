import { AlertTriangle, CheckCircle, Circle } from "lucide-react";

const Check = ({ check, onShow }) => (
  <li className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-3" data-testid={`check-${check.id}`}>
    {check.level === "fix"
      ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
      : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" aria-hidden="true" />}
    <p className="min-w-0 flex-1 text-sm leading-snug text-zinc-100">{check.text}</p>
    {(check.pieceId || check.find) && (
      <button type="button" onClick={() => onShow(check)} aria-label={`Show me: ${check.text}`} className="-my-1 shrink-0 self-center rounded-lg border border-white/20 px-2 text-xs font-bold text-[#F4793B]">Show me</button>
    )}
  </li>
);

const Group = ({ title, intro, checks, onShow }) => (checks.length ? (
  <section>
    <h2 className="font-heading text-xl text-white">{title}</h2>
    {intro && <p className="mt-1 text-sm text-zinc-300">{intro}</p>}
    <ul className="mt-2 space-y-2">{checks.map((check) => <Check key={check.id} check={check} onShow={onShow} />)}</ul>
  </section>
) : null);

/** What is wrong and why, then what is still missing. An empty plan has nothing wrong with it yet. */
const ChecksTab = ({ checks, empty, onShow }) => {
  const at = (level) => checks.filter((check) => check.level === level);
  const problems = at("fix");
  return (
    <div className="space-y-4">
      <Group title={`${problems.length} to fix`} checks={problems} onShow={onShow} />
      {!problems.length && (
        <section>
          <h2 className="font-heading text-xl text-white">Nothing to fix</h2>
          {empty
            ? <p className="mt-1 text-sm text-zinc-300">As you add pieces, we check that they fit, that you can walk through, and that hot gear is under a hood.</p>
            : <p className="mt-1 flex items-center gap-2 text-sm text-emerald-300"><CheckCircle className="h-4 w-4 shrink-0" aria-hidden="true" /> The pieces on this plan pass our checks.</p>}
        </section>
      )}
      <Group title={`Still to add: ${at("need").length}`} intro="Almost every health or fire inspector asks for these." checks={at("need")} onShow={onShow} />
      <Group title="Worth a thought" checks={at("think")} onShow={onShow} />
      <p className="text-xs text-zinc-400">Not checked here: gas, power, weight and your local rules. Ask your health and fire inspectors before you buy.</p>
    </div>
  );
};

export default ChecksTab;
