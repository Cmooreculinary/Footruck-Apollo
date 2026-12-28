import { Link, useLocation } from "react-router-dom";
import { House } from "lucide-react";
import { SECTIONS, sectionByPath } from "@/config/tools";

const TABS = [{ path: "/dashboard", label: "Home", icon: House }, ...SECTIONS];
const HIDDEN_ON = ["/", "/login"];

/** Menu bar along the bottom of phone screens. Computers use the links at the top. */
const PhoneNav = () => {
  const { pathname } = useLocation();
  if (HIDDEN_ON.includes(pathname)) return null;
  const here = sectionByPath(pathname)?.path || pathname;
  return (
    <>
      <div className="h-[calc(4rem+env(safe-area-inset-bottom))] lg:hidden print:hidden" aria-hidden="true" />
      <nav aria-label="Main menu" data-testid="phone-nav" className="smoke-bar fixed inset-x-0 bottom-0 z-40 grid h-[calc(4rem+env(safe-area-inset-bottom))] grid-cols-5 border-t border-white/10 pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden">
        {TABS.map(({ path, label, icon: Icon }) => (
          <Link key={path} to={path} aria-current={here === path ? "page" : undefined} className={`flex flex-col items-center justify-center gap-1 text-xs font-medium ${here === path ? "text-[#F4793B]" : "text-zinc-300"}`}>
            <Icon className="h-5 w-5" aria-hidden="true" />
            {label}
          </Link>
        ))}
      </nav>
    </>
  );
};

export default PhoneNav;
