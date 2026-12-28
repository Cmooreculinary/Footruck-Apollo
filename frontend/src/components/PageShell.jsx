import { Link } from "react-router-dom";
import { ChevronLeft } from "lucide-react";
import AppHeader from "@/components/AppHeader";
import SEO from "@/components/SEO";
import SupportLink from "@/components/SupportLink";
import { sectionByPath, toolByPath } from "@/config/tools";

export const fieldClass = "w-full min-h-[44px] rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#EC5B13]";
export const primaryButton = "inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl bg-[#EC5B13] px-5 text-sm font-bold text-[#0D0D0D] hover:bg-[#F2742F] disabled:opacity-50";
export const secondaryButton = "inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl border border-white/15 px-5 text-sm font-semibold text-zinc-200 hover:bg-white/5 disabled:opacity-50";
export const cardClass = "smoke rounded-2xl p-5 sm:p-6";

const footerLink = "inline-flex items-center px-2 text-zinc-400 hover:text-white";

export const SiteFooter = () => (
  <footer className="border-t border-white/5 max-lg:pb-[var(--save-bar)] print:hidden">
    <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 gap-y-1 px-4 py-6 text-sm text-zinc-400 sm:px-6">
      <SupportLink />
      <Link to="/pricing" className={footerLink}>Pricing</Link>
      <Link to="/privacy" className={footerLink}>Privacy</Link>
      <Link to="/terms" className={footerLink}>Terms</Link>
      <span className="w-full px-2 sm:ml-auto sm:w-auto">&copy; {new Date().getFullYear()} Blue Collar Apps Co.</span>
    </div>
  </footer>
);

/** The frame of every form screen. A tool's name comes from the registry, so it is the same everywhere. */
const PageShell = ({ title, heading, intro, path, wide = false, actions, children }) => {
  const tool = toolByPath(path);
  const name = tool?.name || title;
  const section = tool && sectionByPath(path);

  return (
    <div className="flex min-h-screen flex-col bg-transparent text-zinc-100 print:text-black">
      <SEO title={`${name} - Foodtruck Apollo`} description={intro || tool?.desc} url={path} />
      <AppHeader />
      {/* At least a phone screen high, so the footer does not flash by while saved work is loading. */}
      <main className={`mx-auto w-full min-w-0 flex-1 px-4 pb-10 pt-3 max-lg:min-h-[calc(100vh-4rem)] sm:px-6 print:min-h-0 ${wide ? "max-w-6xl" : "max-w-3xl"}`}>
        {section && (
          <Link to={section.path} className="-ml-1 inline-flex items-center gap-1 text-sm text-zinc-400 hover:text-white print:hidden" data-testid="section-link">
            <ChevronLeft className="h-4 w-4" aria-hidden="true" /> {section.label}
          </Link>
        )}
        <div className={`flex flex-wrap items-end justify-between gap-4 ${section ? "" : "pt-4"}`}>
          <div className="min-w-0">
            <h1 className="font-heading text-3xl font-extrabold tracking-tight sm:text-4xl">{heading || name}</h1>
            {intro && <p className="mt-2 max-w-2xl text-zinc-400 print:text-black">{intro}</p>}
          </div>
          {actions && <div className="flex flex-wrap gap-2 print:hidden" data-testid="page-actions">{actions}</div>}
        </div>
        <div className="mt-6 space-y-6">{children}</div>
      </main>
      <SiteFooter />
    </div>
  );
};

export default PageShell;
