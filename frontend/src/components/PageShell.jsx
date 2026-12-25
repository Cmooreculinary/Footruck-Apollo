import { Link } from "react-router-dom";
import { Truck } from "lucide-react";
import SEO from "@/components/SEO";
import SupportLink from "@/components/SupportLink";

export const LegalLinks = () => (
  <>
    <Link to="/privacy" className="hover:text-white transition-colors">Privacy</Link>
    <Link to="/terms" className="hover:text-white transition-colors">Terms</Link>
  </>
);

export const fieldClass = "w-full min-h-[44px] rounded-lg border border-white/15 bg-[#14171f] px-3 py-2 text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#EC5B13]";
export const primaryButton = "inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl bg-[#EC5B13] px-5 text-sm font-bold text-[#0D0D0D] hover:bg-[#F2742F] disabled:opacity-50";
export const secondaryButton = "inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl border border-white/15 px-5 text-sm font-semibold text-zinc-200 hover:bg-white/5 disabled:opacity-50";
export const cardClass = "rounded-2xl border border-white/10 bg-white/[0.03] p-5 sm:p-6";

const PageShell = ({ title, heading = title, intro, path, wide = false, children }) => (
  <div className="flex min-h-screen flex-col bg-[#0a0d14] text-zinc-100">
    <SEO title={`${title} - Foodtruck Apollo`} description={intro} url={path} />
    <header className="border-b border-white/5 print:hidden">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link to="/dashboard" className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#EC5B13]"><Truck className="h-5 w-5 text-white" /></span>
          <span className="font-heading text-lg font-bold">Foodtruck Apollo</span>
        </Link>
        <Link to="/dashboard" className="py-3 text-sm text-zinc-400 hover:text-white">Dashboard</Link>
      </div>
    </header>
    <main className={`mx-auto w-full flex-1 px-4 py-8 sm:px-6 sm:py-10 ${wide ? "max-w-5xl" : "max-w-3xl"}`}>
      <h1 className="font-heading text-3xl font-extrabold tracking-tight sm:text-4xl">{heading}</h1>
      {intro && <p className="mt-2 max-w-2xl text-zinc-400">{intro}</p>}
      <div className="mt-8 space-y-6">{children}</div>
    </main>
    <footer className="border-t border-white/5 print:hidden">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-5 gap-y-1 px-4 py-6 text-sm text-zinc-500 sm:px-6">
        <span>&copy; {new Date().getFullYear()} Blue Collar Apps Co.</span>
        <LegalLinks />
        <SupportLink />
      </div>
    </footer>
  </div>
);

export default PageShell;
