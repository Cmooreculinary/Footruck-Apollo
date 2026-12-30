import { Link, NavLink, useLocation } from "react-router-dom";
import { LogIn, Smartphone, Truck, User } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { SECTIONS, sectionByPath } from "@/config/tools";
import { useWallet } from "@/hooks/useWallet";
import { signInPath } from "@/lib/nextPath.mjs";
import { timeNotice } from "@/lib/timeLeft.mjs";

const pill = "flex h-11 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-white/15 px-3 text-sm font-medium text-zinc-200 hover:border-white/35 hover:text-white";

/** Who is using the app. `compact` leaves only the icon on phones, to make room for a screen's own buttons. */
const AccountButton = ({ compact }) => {
  const { user, loading, service, authError } = useAuth();
  const { pathname, search } = useLocation();
  const words = compact ? "sr-only md:not-sr-only" : "";

  if (loading) return <span className="h-11 w-11 shrink-0 animate-pulse rounded-full bg-white/[0.06]" aria-hidden="true" />;
  if (user || authError) {
    const initial = user?.name?.trim().charAt(0).toUpperCase() || user?.email?.charAt(0).toUpperCase();
    return (
      <Link to="/account" aria-label="Account" title="Account" data-testid="account-link" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full">
        <span className="flex h-9 w-9 items-center justify-center rounded-full border border-[#EC5B13]/50 bg-[#EC5B13]/20 text-base font-bold text-white">
          {initial || <User className="h-4 w-4" aria-hidden="true" />}
        </span>
      </Link>
    );
  }
  if (service?.accounts) {
    return (
      <Link to={signInPath(pathname + search)} className={pill} data-testid="login-btn" title="Sign in">
        <LogIn className="h-4 w-4" aria-hidden="true" />
        <span className={words}>Sign in</span>
      </Link>
    );
  }
  return (
    <Link to="/account" className={pill} data-testid="device-link" title="On this device">
      <Smartphone className="h-4 w-4" aria-hidden="true" />
      <span className={words}>On this device</span>
    </Link>
  );
};

/** Signed in here before, and the sign-in ran out. Every screen would look empty without this. */
const SignedOutBar = () => {
  const { sessionEnded } = useAuth();
  const { pathname, search } = useLocation();
  if (!sessionEnded || pathname === "/account") return null;
  return (
    <p role="status" className="border-b border-amber-400/30 bg-[#2b2110] px-4 py-1 text-center text-sm text-amber-100 print:hidden" data-testid="signed-out-bar">
      You were signed out.{" "}
      <Link to={signInPath(pathname + search)} className="inline-flex min-h-[44px] items-center font-semibold underline">Sign in to see your saved work</Link>
    </p>
  );
};

/** When the free day or the paid year ends. Only once selling is on. */
const TimeBar = () => {
  const { wallet } = useWallet();
  const { pathname } = useLocation();
  const notice = timeNotice(wallet);
  if (!notice) return null;
  return (
    <p role="status" className={`border-b px-4 py-1 text-center text-sm print:hidden ${notice.ended ? "border-amber-400/30 bg-[#2b2110] text-amber-100" : "border-white/10 bg-[#141c25] text-zinc-300"}`} data-testid="time-bar">
      {notice.text}{" "}
      {pathname !== "/pricing" && <Link to="/pricing" className="inline-flex min-h-[44px] items-center font-semibold underline">{notice.link}</Link>}
    </p>
  );
};

/** The one header every screen has. A workbench screen passes its name as `title` and its buttons as `actions`. */
const AppHeader = ({ title, actions }) => {
  const { user, service } = useAuth();
  const { pathname } = useLocation();
  const here = sectionByPath(pathname)?.path;
  const links = [{ path: "/dashboard", label: "Home" }, ...SECTIONS];

  return (
    <>
      <header className="smoke-bar sticky top-0 z-50 h-16 border-b border-white/10 print:hidden" data-testid="app-header">
        <div className="mx-auto flex h-full max-w-7xl items-center gap-2 px-2 sm:gap-3 sm:px-6">
          <Link to="/dashboard" aria-label="Foodtruck Apollo home" className="flex h-11 shrink-0 items-center gap-2.5">
            <span className="flex h-11 w-11 items-center justify-center">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#EC5B13]"><Truck className="h-5 w-5 text-[#0D0D0D]" aria-hidden="true" /></span>
            </span>
            {!title && <span className="font-heading whitespace-nowrap text-xl">Foodtruck Apollo</span>}
          </Link>
          {title ? <h1 className="font-heading min-w-0 flex-1 text-lg leading-none text-white sm:text-2xl">{title}</h1> : <span className="flex-1" />}
          <nav aria-label="Sections" className="hidden items-center gap-1 lg:flex">
            {links.map((link) => (
              <NavLink
                key={link.path} to={link.path}
                aria-current={link.path === pathname || link.path === here ? "page" : undefined}
                className={`rounded-lg px-3 text-sm font-medium ${link.path === pathname || link.path === here ? "text-[#F4793B]" : "text-zinc-300 hover:text-white"}`}
              >
                {link.label}
              </NavLink>
            ))}
          </nav>
          {actions && <div className="flex shrink-0 items-center gap-1 sm:gap-2">{actions}</div>}
          <AccountButton compact={Boolean(title)} />
        </div>
      </header>
      <SignedOutBar />
      {user && service?.shop && <TimeBar />}
    </>
  );
};

export default AppHeader;
