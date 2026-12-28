import { Link } from "react-router-dom";
import { ArrowRight, ChevronRight, Truck } from "lucide-react";
import SEO from "@/components/SEO";
import { SiteFooter, primaryButton, secondaryButton } from "@/components/PageShell";
import { useAuth } from "@/contexts/AuthContext";
import { SECTIONS, TOOLS } from "@/config/tools";
import { VEHICLES } from "@/config/vehicles";
import { PAINT_CATALOG } from "@/config/paintCatalog";
import { signInPath } from "@/lib/nextPath.mjs";

const HERO_IMG = "/trucks/truck_03.webp";
const OG_IMAGE = "/og-image.jpg";

const PITCH = "Paint your truck, fit out the kitchen, price your food and keep track of permits, all on your phone.";

// What a tool needs before it can be used, said on its card.
const toolNote = (path, service, loading) => {
  if (loading) return "";
  if (path === "/startup-budget") return service.shop ? "Part of Pro" : "Coming soon";
  if (path === "/chef-panel") return service.panel ? "Needs an account" : "Coming soon";
  return "";
};

const LandingPage = () => {
  const { user, loading, service, authError } = useAuth();
  const known = Boolean(user || authError);

  return (
    <div className="min-h-screen bg-transparent text-white" data-testid="landing-page">
      <SEO title="Foodtruck Apollo" description={PITCH} image={OG_IMAGE} url="/" />

      <header className="smoke-bar sticky top-0 z-50 border-b border-white/10" data-testid="main-nav">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-2 px-4 sm:px-6">
          <Link to="/" className="flex min-w-0 items-center gap-2">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EC5B13] max-[359px]:hidden">
              <Truck className="h-5 w-5 text-[#0D0D0D]" aria-hidden="true" />
            </span>
            <span className="font-heading whitespace-nowrap text-xl tracking-wide max-[359px]:text-lg sm:text-2xl">Foodtruck Apollo</span>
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
        <section className="mx-auto grid max-w-5xl items-center gap-4 px-4 pb-10 pt-2 sm:px-6 lg:grid-cols-2 lg:py-16" data-testid="hero-section">
          {/* The truck photo has a black background, so "lighten" lets it sit in the smoke with no edges. */}
          <img src={HERO_IMG} alt="A food truck with its serving window open" className="mx-auto max-h-[30vh] w-full object-contain mix-blend-lighten lg:order-2 lg:max-h-none" fetchPriority="high" />
          <div>
            <h1 className="font-heading text-4xl leading-tight tracking-tight sm:text-6xl">
              Plan your first <span className="text-gradient-warm whitespace-nowrap">food truck</span>
            </h1>
            <p className="mt-3 max-w-lg text-lg leading-snug text-zinc-300">{PITCH}</p>
            <div className="mt-5 flex flex-col gap-3 sm:flex-row">
              <Link to="/dashboard" className={`${primaryButton} !min-h-[52px] !text-base`} data-testid="hero-cta-primary">
                Start planning <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </Link>
              <Link to="/paint-shop" className={`${secondaryButton} !min-h-[52px] !text-base`} data-testid="hero-cta-secondary">Paint a truck</Link>
            </div>
            {!loading && !known && (
              <p className="mt-3 text-sm text-zinc-400" data-testid="no-account-note">
                No account needed. {service.accounts ? "Your work stays on this device until you make one." : "Your work stays on this device."}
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
