import { AlertTriangle, CheckCircle, Circle, Loader2 } from "lucide-react";

const button = "shrink-0 rounded-lg border border-white/20 px-3 text-xs font-bold text-[#F4793B]";

const Check = ({ check, onShow, onAdd }) => (
  <li className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-white/10 bg-white/[0.04] p-3" data-testid={`check-${check.id}`}>
    <span className="flex min-w-0 flex-1 basis-44 items-start gap-3">
    {check.level === "fix"
      ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
      : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" aria-hidden="true" />}
    <span className="min-w-0 flex-1 text-sm leading-snug text-zinc-100">{check.text}</span>
    </span>
    <span className="ml-auto flex flex-wrap gap-2">
      {check.pieceId && <button type="button" onClick={() => onShow(check)} aria-label={`Show me: ${check.text}`} className={button}>Show me</button>}
      {check.find && <button type="button" onClick={() => onAdd(check)} aria-label={`${check.add || "Find one"}: ${check.text}`} className={button}>{check.add || "Find one"}</button>}
    </span>
  </li>
);

const Group = ({ title, intro, checks, children, ...actions }) => (checks.length ? (
  <section>
    <h2 className="font-heading text-xl text-white">{title}</h2>
    {intro && <p className="mt-1 text-sm text-zinc-300">{intro}</p>}
    {children}
    <ul className="mt-2 space-y-2">{checks.map((check) => <Check key={check.id} check={check} {...actions} />)}</ul>
  </section>
) : null);

/** What is wrong and why, then what is still missing. An empty plan has nothing wrong with it yet. */
const ChecksTab = ({ checks, empty, onShow, onAdd, onArrange, onPutBack, arranging }) => {
  const at = (level) => checks.filter((check) => check.level === level);
  const problems = at("fix");
  const back = onPutBack && (
    <p className="mt-2 flex flex-wrap items-center gap-x-3 text-sm text-zinc-200">
      We moved your pieces.
      <button type="button" onClick={onPutBack} className="min-h-[44px] font-semibold text-[#F4793B] underline" data-testid="put-back">Put them back</button>
    </p>
  );
  return (
    <div className="space-y-4">
      <Group title={`${problems.length} to fix`} checks={problems} onShow={onShow} onAdd={onAdd}>
        {back || ((onArrange || arranging) && (
          <div className="mt-2">
            <button type="button" onClick={onArrange} disabled={arranging} className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#EC5B13] px-5 font-bold text-[#0D0D0D] hover:bg-[#F2742F] disabled:opacity-70" data-testid="arrange">
              {arranging && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {arranging ? "Arranging…" : "Arrange it for me"}
            </button>
            <p className="mt-1 text-xs text-zinc-300">We look for a way to give every piece room. You can put them back.</p>
          </div>
        ))}
      </Group>
      {!problems.length && (
        <section>
          <h2 className="font-heading text-xl text-white">Nothing to fix</h2>
          {empty
            ? <p className="mt-1 text-sm text-zinc-300">As you add pieces, we check that they fit, that you can walk through, and that hot gear is under a hood.</p>
            : <p className="mt-1 flex items-center gap-2 text-sm text-emerald-300"><CheckCircle className="h-4 w-4 shrink-0" aria-hidden="true" /> The pieces on this plan pass our checks.</p>}
          {back}
        </section>
      )}
      <Group title={`Still to add: ${at("need").length}`} intro="Almost every health or fire inspector asks for these." checks={at("need")} onShow={onShow} onAdd={onAdd} />
      <Group title="Worth a thought" checks={at("think")} onShow={onShow} onAdd={onAdd} />
      <p className="text-xs text-zinc-400">Not checked here: gas, power, weight and your local rules. Ask your health and fire inspectors before you buy.</p>
    </div>
  );
};

export default ChecksTab;
