import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import PageShell from "@/components/PageShell";
import { useSummary } from "@/components/useSummary";
import { useAuth } from "@/contexts/AuthContext";
import { SECTIONS, TOOLS } from "@/config/tools";
import { localDate } from "@/lib/permits.mjs";
import { toolStates } from "@/lib/planSteps.mjs";

// Tools that need something the server may not have switched on yet.
const NEEDS = { "/startup-budget": "shop", "/chef-panel": "panel" };

const SectionPage = ({ id }) => {
  const section = SECTIONS.find((item) => item.id === id);
  const { summary } = useSummary();
  const { loading, service } = useAuth();
  const states = toolStates(summary, localDate());
  const stateOf = (path) => (NEEDS[path] && !loading && !service?.[NEEDS[path]] ? "Coming soon" : states[path]);

  return (
    <PageShell title={section.label} heading={section.title} intro={section.intro} path={section.path}>
      <ul className="smoke divide-y divide-white/10 overflow-hidden rounded-2xl" data-testid="section-tools">
        {TOOLS.filter((tool) => tool.section === id).map(({ path, name, desc, icon: Icon }) => (
          <li key={path}>
            <Link to={path} className="flex items-center gap-3 px-4 py-3 hover:bg-white/5" data-testid={`nav-${path.slice(1)}`}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EC5B13]/10"><Icon className="h-5 w-5 text-[#F4793B]" aria-hidden="true" /></span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-white">{name}</span>
                <span className="block text-sm text-zinc-400">{desc}</span>
                {stateOf(path) && <span className={`block break-words text-sm font-medium ${stateOf(path) === "Coming soon" ? "text-zinc-300" : "text-emerald-300"}`} data-testid="tool-state">{stateOf(path)}</span>}
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-zinc-500" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </PageShell>
  );
};

export default SectionPage;
