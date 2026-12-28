import React, { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check, Paintbrush, ChefHat, Truck, Store, Calculator, Users, BarChart2, Compass, Timer, Sparkles } from "lucide-react";
import SEO from "@/components/SEO";
import SupportLink from "@/components/SupportLink";
import { TOOLS } from "@/config/tools";

const HERO_IMG = "/trucks/truck_03.webp";
const FEATURE_IMG_1 = "/screens/paint-shop.webp";
const FEATURE_IMG_2 = "/screens/kitchen-builder.webp";
const FEATURE_IMG_3 = "/screens/day-one.webp";
const OG_IMAGE = "/og-image.jpg";

const features = [
  { icon: Paintbrush, title: "Paint Shop", to: "/paint-shop", desc: "Design your dream truck with real-time color, wrap, and accessory previews. See every detail before you commit.", img: FEATURE_IMG_1 },
  { icon: ChefHat, title: "Kitchen Builder", to: "/kitchen-builder", desc: "Plan your mobile kitchen layout with drag-and-drop equipment placement, practical planning checks, and a running equipment cost.", img: FEATURE_IMG_2 },
  { icon: Timer, title: "Day One Practice", to: "/day-one", desc: "Interactive scenario-based simulations prepare you for rush hours, customer surges, and real-world decisions.", img: FEATURE_IMG_3 },
];

const tools = [
  { icon: Store, label: "Equipment Showroom" },
  { icon: Calculator, label: "Break-Even" },
  { icon: Users, label: "Your Customers" },
  { icon: BarChart2, label: "Recipe Builder" },
  { icon: Compass, label: "Permits" },
  { icon: Truck, label: "Payroll" },
];

const steps = [
  { num: "01", title: "Design Your Truck", desc: "Choose your chassis, pick a color, then spend your simulated capital on wraps, signs, and lighting." },
  { num: "02", title: "Plan Your Kitchen", desc: "Lay out your equipment, run planning checks for missing essentials, and total your equipment cost." },
  { num: "03", title: "Master Your Numbers", desc: "Run break-even analysis, build recipes with real costing, and plan your payroll before Day One." },
  { num: "04", title: "Launch With Confidence", desc: "Navigate permits, train your crew, and practice your first day before it happens." },
];

const AnimatedSection = ({ children, className = "" }) => {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { el.classList.add("animate-fade-in-up"); observer.unobserve(el); }
    }, { threshold: 0.1 });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return <div ref={ref} className={`opacity-0 ${className}`}>{children}</div>;
};

const LandingPage = () => {
  return (
    <div className="min-h-screen bg-transparent text-white overflow-hidden" data-testid="landing-page">
      <SEO title="Foodtruck Apollo" description="The platform for serious food truck entrepreneurs. Design, plan, and launch your mobile food business with professional-grade tools." image={OG_IMAGE} url="/" />

      {/* === NAVIGATION === */}
      <nav className="fixed top-0 left-0 right-0 z-50 smoke-bar border-b border-white/10" data-testid="main-nav">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#EC5B13] flex items-center justify-center">
              <Truck className="w-5 h-5 text-white" />
            </div>
            <span className="font-heading whitespace-nowrap text-xl sm:text-2xl font-bold tracking-wide text-white">Foodtruck Apollo</span>
          </Link>
          <div className="hidden md:flex items-center gap-8">
            <Link to="/paint-shop" className="text-sm text-zinc-400 hover:text-white transition-colors font-medium">Paint Shop</Link>
            <Link to="/kitchen-outfitter" className="text-sm text-zinc-400 hover:text-white transition-colors font-medium">Showroom</Link>
            <Link to="/pricing" className="text-sm text-zinc-400 hover:text-white transition-colors font-medium">Pricing</Link>
          </div>
          <Link to="/dashboard" className="flex items-center gap-2 whitespace-nowrap px-4 sm:px-5 py-2.5 bg-[#EC5B13] hover:bg-[#F2742F] text-[#0D0D0D] text-sm font-semibold rounded-full transition-colors" data-testid="nav-get-started">
            Get Started <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </nav>

      <main>
      {/* === HERO === */}
      <section className="relative min-h-[100vh] flex items-end lg:items-center pb-12 sm:pb-20 pt-[19.25rem] sm:pt-32" data-testid="hero-section">
        {/* The truck photo has a black background, so "lighten" lets it sit in the smoke with no edges. */}
        <div className="pointer-events-none absolute inset-0">
          <img src={HERO_IMG} alt="" className="absolute right-[-8%] top-16 w-[116%] max-w-none mix-blend-lighten sm:right-0 sm:top-24 sm:w-[80%] lg:top-1/2 lg:w-[55%] lg:-translate-y-1/2" loading="eager" fetchPriority="high" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0f151c] via-[#0f151c]/30 to-transparent lg:via-transparent" />
        </div>
        <div className="relative z-10 max-w-7xl mx-auto px-6 w-full">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-[#EC5B13]/30 bg-[#EC5B13]/10 mb-8 animate-fade-in-up">
              <Sparkles className="w-3.5 h-3.5 text-[#EC5B13]" />
              <span className="text-xs font-semibold text-[#EC5B13] tracking-wide uppercase">See your truck in 30 colors</span>
            </div>
            <h1 className="font-heading text-5xl sm:text-6xl lg:text-7xl font-extrabold leading-[1.05] tracking-tight mb-6 animate-fade-in-up stagger-1">
              Build Your<br />
              <span className="text-gradient-warm">Food Truck</span><br />
              Empire
            </h1>
            <p className="text-lg text-zinc-400 leading-relaxed max-w-lg mb-10 animate-fade-in-up stagger-2">
              Professional-grade tools for designing your truck, planning your kitchen, and mastering your finances. From first sketch to opening day.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 animate-fade-in-up stagger-3">
              <Link to="/dashboard" className="group inline-flex items-center justify-center gap-2.5 px-8 py-4 bg-[#EC5B13] hover:bg-[#F2742F] text-[#0D0D0D] font-bold rounded-full text-base transition-all hover:shadow-lg hover:shadow-[#EC5B13]/20" data-testid="hero-cta-primary">
                Start Building Free
                <ArrowRight className="w-5 h-5 group-hover:translate-x-0.5 transition-transform" />
              </Link>
              <Link to="/paint-shop" className="inline-flex items-center justify-center gap-2.5 px-8 py-4 bg-white/5 hover:bg-white/10 border border-white/10 text-white font-semibold rounded-full text-base transition-all" data-testid="hero-cta-secondary">
                <Paintbrush className="w-5 h-5" />
                Try the Paint Shop
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* === SOCIAL PROOF BAR === */}
      <section className="relative border-y border-white/5 py-12 smoke-bar" data-testid="stats-section">
        <div className="max-w-7xl mx-auto px-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
            {[
              { value: String(TOOLS.length), label: "Planning Tools" },
              { value: "76", label: "Equipment Items" },
              { value: "21", label: "Vehicles" },
              { value: "30", label: "Paint Colors" },
            ].map((s, i) => (
              <div key={i} className="text-center">
                <div className="font-heading text-4xl md:text-5xl font-extrabold text-gradient-warm mb-1">{s.value}</div>
                <div className="text-sm text-zinc-500 font-medium uppercase tracking-wider">{s.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* === FEATURES WITH IMAGES === */}
      <section className="py-24 px-6" data-testid="features-section">
        <div className="max-w-7xl mx-auto">
          <AnimatedSection>
            <div className="mb-20">
              <h2 className="font-heading text-3xl md:text-4xl lg:text-5xl font-extrabold tracking-tight mb-4">
                Everything you need.<br /><span className="text-zinc-500">Nothing you don't.</span>
              </h2>
            </div>
          </AnimatedSection>
          <div className="space-y-24">
            {features.map((f, i) => (
              <AnimatedSection key={i}>
                <div className={`grid lg:grid-cols-2 gap-12 items-center ${i % 2 === 1 ? "lg:direction-rtl" : ""}`}>
                  <div className={`${i % 2 === 1 ? "lg:order-2" : ""}`}>
                    <div className="w-14 h-14 rounded-2xl bg-[#EC5B13]/10 border border-[#EC5B13]/20 flex items-center justify-center mb-6">
                      <f.icon className="w-7 h-7 text-[#EC5B13]" />
                    </div>
                    <h3 className="font-heading text-2xl md:text-3xl font-bold mb-4">{f.title}</h3>
                    <p className="text-zinc-400 text-lg leading-relaxed mb-6">{f.desc}</p>
                    <Link to={f.to} className="inline-flex items-center gap-2 text-[#F4793B] font-semibold hover:gap-3 transition-all">
                      Open {f.title} <ArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
                  <div className={`smoke relative rounded-2xl overflow-hidden aspect-[4/3] p-2 ${i % 2 === 1 ? "lg:order-1" : ""}`}>
                    <img src={f.img} alt={`Screen from the ${f.title}`} className="h-full w-full rounded-xl object-cover" loading="lazy" />
                  </div>
                </div>
              </AnimatedSection>
            ))}
          </div>
        </div>
      </section>

      {/* === HOW IT WORKS === */}
      <section className="py-24 px-6 bg-black/20 border-y border-white/5" data-testid="process-section">
        <div className="max-w-7xl mx-auto">
          <AnimatedSection>
            <div className="text-center mb-20">
              <h2 className="font-heading text-3xl md:text-4xl lg:text-5xl font-extrabold tracking-tight mb-4">
                From dream to <span className="text-gradient-warm">Day One</span>
              </h2>
              <p className="text-zinc-500 text-lg max-w-xl mx-auto">A clear path from concept to your first customer.</p>
            </div>
          </AnimatedSection>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8">
            {steps.map((step, i) => (
              <AnimatedSection key={i} className={`stagger-${i + 1}`}>
                <div className="relative p-6 smoke rounded-2xl hover:border-[#EC5B13]/30 transition-colors group h-full">
                  <span aria-hidden="true" className="font-heading text-5xl font-extrabold text-white/5 group-hover:text-[#EC5B13]/10 transition-colors">{step.num}</span>
                  <h3 className="font-heading text-xl font-bold mt-2 mb-3">{step.title}</h3>
                  <p className="text-zinc-500 text-sm leading-relaxed">{step.desc}</p>
                </div>
              </AnimatedSection>
            ))}
          </div>
        </div>
      </section>

      {/* === MORE TOOLS === */}
      <section className="py-24 px-6" data-testid="tools-section">
        <div className="max-w-7xl mx-auto">
          <AnimatedSection>
            <div className="text-center mb-16">
              <h2 className="font-heading text-3xl md:text-4xl font-extrabold tracking-tight mb-4">Plus a full suite of business tools</h2>
              <p className="text-zinc-500 text-lg">Everything an aspiring food truck owner needs, in one place.</p>
            </div>
          </AnimatedSection>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            {tools.map((t, i) => (
              <AnimatedSection key={i} className={`stagger-${i + 1}`}>
                <div className="flex flex-col items-center gap-3 p-6 smoke rounded-2xl hover:bg-white/[0.08] hover:border-[#EC5B13]/20 transition-all text-center group">
                  <div className="w-12 h-12 rounded-xl bg-[#EC5B13]/10 flex items-center justify-center group-hover:bg-[#EC5B13]/20 transition-colors">
                    <t.icon className="w-6 h-6 text-[#EC5B13]" />
                  </div>
                  <span className="text-sm font-semibold text-zinc-300">{t.label}</span>
                </div>
              </AnimatedSection>
            ))}
          </div>
        </div>
      </section>

      {/* === FINAL CTA === */}
      <section className="relative py-32 px-6 overflow-hidden" data-testid="final-cta">
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-[#EC5B13]/5 to-[#EC5B13]/10" />
        <div className="relative z-10 max-w-3xl mx-auto text-center">
          <AnimatedSection>
            <h2 className="font-heading text-4xl md:text-5xl lg:text-6xl font-extrabold tracking-tight mb-6">
              Ready to build<br />something <span className="text-gradient-warm">real</span>?
            </h2>
            <p className="text-zinc-400 text-lg mb-8 max-w-xl mx-auto">
              Start with 10,000 in simulated capital. Spend it on your truck, not on mistakes.
            </p>
            <div className="flex flex-wrap gap-4 justify-center mb-12">
              {["Free to start", "No credit card", "Save your progress", "No monthly plan"].map((item, i) => (
                <div key={i} className="flex items-center gap-2 text-zinc-400 text-sm">
                  <Check className="w-4 h-4 text-[#EC5B13]" />
                  <span>{item}</span>
                </div>
              ))}
            </div>
            <Link to="/dashboard" className="group inline-flex items-center gap-3 px-10 py-5 bg-[#EC5B13] hover:bg-[#F2742F] text-[#0D0D0D] font-bold rounded-full text-lg transition-all hover:shadow-xl hover:shadow-[#EC5B13]/25" data-testid="final-cta-btn">
              Get Started Free
              <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </Link>
          </AnimatedSection>
        </div>
      </section>

      </main>

      {/* === FOOTER === */}
      <footer className="border-t border-white/5 py-12 px-6" data-testid="footer">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col md:flex-row items-center justify-between gap-8">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#EC5B13] flex items-center justify-center">
                <Truck className="w-4 h-4 text-white" />
              </div>
              <span className="font-heading whitespace-nowrap text-xl sm:text-2xl font-bold tracking-wide text-white">Foodtruck Apollo</span>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-1">
              <Link to="/dashboard" className="text-sm text-zinc-500 hover:text-white transition-colors">Home</Link>
              <Link to="/paint-shop" className="text-sm text-zinc-500 hover:text-white transition-colors">Paint Shop</Link>
              <Link to="/kitchen-outfitter" className="text-sm text-zinc-500 hover:text-white transition-colors">Showroom</Link>
              <Link to="/pricing" className="text-sm text-zinc-500 hover:text-white transition-colors">Pricing</Link>
              <Link to="/privacy" className="text-sm text-zinc-500 hover:text-white transition-colors">Privacy</Link>
              <Link to="/terms" className="text-sm text-zinc-500 hover:text-white transition-colors">Terms</Link>
              <SupportLink />
            </div>
            <div className="text-xs text-zinc-500">&copy; {new Date().getFullYear()} Blue Collar Apps Co.</div>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;
