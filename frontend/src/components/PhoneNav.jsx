import { NavLink, useLocation } from "react-router-dom";
import { LayoutGrid, Paintbrush, ChefHat, Calculator, Rocket } from "lucide-react";

const TABS = [
  { to: "/dashboard", label: "Home", icon: LayoutGrid },
  { to: "/paint-shop", label: "Truck", icon: Paintbrush },
  { to: "/kitchen-builder", label: "Kitchen", icon: ChefHat },
  { to: "/break-even", label: "Money", icon: Calculator },
  { to: "/launch-checklist", label: "Launch", icon: Rocket },
];
const HIDDEN_ON = ["/", "/login"];

/** Menu bar along the bottom of phone screens. Computers use the links at the top. */
const PhoneNav = () => {
  const { pathname } = useLocation();
  if (HIDDEN_ON.includes(pathname)) return null;
  return (
    <>
      <div className="h-[calc(4rem+env(safe-area-inset-bottom))] lg:hidden print:hidden" aria-hidden="true" />
      <nav aria-label="Main tools" data-testid="phone-nav" className="smoke-bar fixed inset-x-0 bottom-0 z-40 grid h-[calc(4rem+env(safe-area-inset-bottom))] grid-cols-5 border-t border-white/10 pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden">
        {TABS.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} className={({ isActive }) => `flex flex-col items-center justify-center gap-1 text-xs font-medium ${isActive ? "text-[#F4793B]" : "text-zinc-300"}`}>
            <Icon className="h-5 w-5" aria-hidden="true" />
            {label}
          </NavLink>
        ))}
      </nav>
    </>
  );
};

export default PhoneNav;
