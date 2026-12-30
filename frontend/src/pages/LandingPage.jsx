import { Link } from "react-router-dom";
import { ArrowRight, ChevronRight, Truck } from "lucide-react";
import SEO from "@/components/SEO";
import { SiteFooter, primaryButton, secondaryButton } from "@/components/PageShell";
import { useAuth } from "@/contexts/AuthContext";
import { SECTIONS, TOOLS } from "@/config/tools";
import { OTHER_KINDS, VEHICLES } from "@/config/vehicles";
import { PAINT_CATALOG } from "@/config/paintCatalog";
import { signInPath } from "@/lib/nextPath.mjs";

const HERO_IMG = "/trucks/hero.webp"; // truck_03 cut out of its black background
const OG_IMAGE = "/og-image.jpg";

// For search engines and shared links. The same words are in index.html, for sites that do not run the app.
const ABOUT = "Plan your food truck, trailer, cart or kiosk before you spend real money: design it, lay out the kitchen, price the menu and check the numbers.";
const PITCH = "Paint your truck, fit out the kitchen, price your food and keep track of permits, all on your phone.";

// What a tool needs before it can be used, said on its card.
const toolNote = (path, service, loading) => {
  if (loading) return "";
  if (path === "/startup-budget") return service.shop ? "" : "Coming soon";
  if (path === "/chef-panel") return !service.panel ? "Coming soon" : service.shop ? "" : "Needs an account";
  return "";
};

const LandingPage = () => {
  const { user, loading, service, authError } = useAuth();
  const known = Boolean(user || authError);

  return (
    <div className="min-h-screen bg-transparent text-white" data-testid="landing-page">
      <SEO title="Foodtruck Apollo" description={ABOUT} image={OG_IMAGE} url="/" />

      <header className="smoke-bar sticky top-0 z-50 border-b border-white/10" data-testid="main-nav">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-2 px-4 sm:px-6">
          <Link to="/" className="flex min-w-0 items-center gap-2">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EC5B13] max-[359px]:hidden">
              <Truck className="h-5 w-5 text-[#0D0D0D]" aria-hidden="true" />
            </span>
            <span className="font-heading min-w-0 truncate text-xl tracking-wide max-[359px]:text-lg sm:text-2xl">Foodtruck Apollo</span>
          </Link>
          {!loading && known && (
            <Link to="/dashboard" className={`${secondaryButton} shrink-0 whitespace-nowrap !px-3`} data-testid="my-plan-link">Go to my plan</Link>
          )}
          {!loading && !known && service.accounts && (
            <Link to={signInPath("/dashboard")} className={`${secondaryButton} shrink-0 whitespace-nowrap`} data-testid="home-sign-in">Sign in</Link>
          )}
        </div>
      </header>

      <main>
        <section className="mx-auto grid max-w-5xl items-center gap-4 px-4 pb-10 pt-2 sm:px-6 sideways:grid-cols-[3fr_2fr] lg:grid-cols-2 lg:py-16" data-testid="hero-section">
          <img src={HERO_IMG} width="1100" height="582" alt="A food truck with its serving window open" className="mx-auto h-auto max-h-[30vh] w-full object-contain pt-3 sideways:order-2 sideways:max-h-none lg:order-2 lg:max-h-none lg:pt-0" fetchPriority="high" />
          <div>
            <h1 className="font-heading text-4xl leading-tight tracking-tight sm:text-6xl sideways:!text-4xl">
              Plan your first <span className="text-gradient-warm whitespace-nowrap">food truck</span>
            </h1>
            {/* Every one has a dot in front of it. The clip hides the dot that would start a line. */}
            <ul className="-ml-4 flex flex-wrap font-heading leading-snug tracking-wide text-zinc-200 [clip-path:inset(0_0_0_1rem)] max-[359px]:text-sm sm:text-xl sideways:!text-base" aria-label="Or plan another kind" data-testid="other-kinds">
              {OTHER_KINDS.map((kind) => (
                <li key={kind} className="whitespace-nowrap before:mx-1.5 before:inline-block before:h-1 before:w-1 before:rounded-full before:bg-[#F4793B] before:align-middle">{kind}</li>
              ))}
            </ul>
            <p className="mt-3 max-w-lg text-lg leading-snug text-zinc-300">{PITCH}</p>
            <div className="mt-5 flex flex-col gap-3 sm:flex-row">
              <Link to="/dashboard" className={`${primaryButton} !min-h-[52px] !text-base`} data-testid="hero-cta-primary">
                Start planning <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </Link>
              <Link to="/paint-shop" className={`${secondaryButton} !min-h-[52px] !text-base`} data-testid="hero-cta-secondary">Paint a truck</Link>
            </div>
            {!loading && !known && (
              <p className="mt-3 text-sm text-zinc-400" data-testid="no-account-note">
                {service.shop ? "Everything is free for 24 hours. You make an account, and no card is needed."
                  : `No account needed. ${service.accounts ? "Your work stays on this device until you make one." : "Your work stays on this device."}`}
              </p>
            )}
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-4 pb-10 sm:px-6" data-testid="tools-section">
          <h2 className="font-heading text-3xl tracking-tight">What you can do</h2>
          <p className="mt-1 text-zinc-400">
            {TOOLS.length} tools. {VEHICLES.length} trucks, trailers, carts and more, in {PAINT_CATALOG.length} colors.
          </p>
          <div className="mt-5 grid gap-6 md:grid-cols-2">
            {SECTIONS.map((section) => (
              <div key={section.id}>
                <h3 className="font-heading text-2xl tracking-wide text-[#F4793B]">{section.title}</h3>
                <ul className="smoke mt-2 divide-y divide-white/10 overflow-hidden rounded-2xl">
                  {TOOLS.filter((tool) => tool.section === section.id).map(({ path, name, desc, icon: Icon }) => (
                    <li key={path}>
                      <Link to={path} className="flex items-center gap-3 px-4 py-3 hover:bg-white/5" data-testid={`home-tool-${path.slice(1)}`}>
                        <Icon className="h-5 w-5 shrink-0 text-[#F4793B]" aria-hidden="true" />
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold">{name}</span>
                          <span className="block text-sm text-zinc-400">{desc}</span>
                          {toolNote(path, service, loading) && <span className="block text-sm font-medium text-zinc-300">{toolNote(path, service, loading)}</span>}
                        </span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-zinc-400" aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <Link to="/dashboard" className={`${primaryButton} mt-8 !min-h-[52px] w-full !text-base sm:w-auto`} data-testid="final-cta-btn">
            Start planning <ArrowRight className="h-5 w-5" aria-hidden="true" />
          </Link>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
};

export default LandingPage;
