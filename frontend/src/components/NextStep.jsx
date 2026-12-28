import { Link, useLocation } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { stepAfter } from "@/lib/planSteps.mjs";

/** Once a step of the plan is saved: the way to the next one. Nothing on screens that are not a step. */
const NextStep = ({ className = "" }) => {
  const next = stepAfter(useLocation().pathname);
  if (!next) return null;
  return (
    <Link to={next.path} className={`inline-flex min-h-[44px] items-center gap-1 font-semibold text-[#F4793B] underline ${className}`} data-testid="next-step-link">
      Next: {next.title} <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
    </Link>
  );
};

export default NextStep;
