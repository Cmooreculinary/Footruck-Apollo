import React, { lazy, Suspense } from "react";
import "@/App.css";
import { BrowserRouter, Routes, Route, Link } from "react-router-dom";
import { Truck, Calculator, Utensils, Timer, School, Rocket, ClipboardList, Banknote, Compass, BarChart2, UserCircle, BookMarked, Paintbrush, ChefHat, LogIn, User, Store, MessagesSquare, Landmark, Coins } from "lucide-react";
import { Toaster } from "sonner";
import ErrorBoundary from "@/components/ErrorBoundary";
import PhoneNav from "@/components/PhoneNav";
import SEO from "@/components/SEO";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { useWallet } from "@/hooks/useWallet";
import { LegalLinks } from "@/components/PageShell";

// Keep the landing page eager for the first paint; load tools on demand.
import LandingPage from "@/pages/LandingPage";
const DayOneSimulator = lazy(() => import("@/pages/DayOneSimulator"));
const SignatureDishDeveloper = lazy(() => import("@/pages/SignatureDishDeveloper"));
const CrewQuartersTraining = lazy(() => import("@/pages/CrewQuartersTraining"));
const DreamKitchen = lazy(() => import("@/pages/DreamKitchen"));
const PayrollPlanning = lazy(() => import("@/pages/PayrollPlanning"));
const ScalingPrepCalculator = lazy(() => import("@/pages/ScalingPrepCalculator"));
const PaperTrailPermits = lazy(() => import("@/pages/PaperTrailPermits"));
const BreakEvenAnalyzer = lazy(() => import("@/pages/BreakEvenAnalyzer"));
const TargetCustomerProfiling = lazy(() => import("@/pages/TargetCustomerProfiling"));
const RecipeBuilder = lazy(() => import("@/pages/RecipeBuilder"));
const PaintShop = lazy(() => import("@/pages/PaintShop"));
const KitchenBuilder = lazy(() => import("@/pages/KitchenBuilder"));
const KitchenOutfitter = lazy(() => import("@/pages/KitchenOutfitter"));
const PricingPage = lazy(() => import("@/pages/PricingPage"));
const TruckShowroom = lazy(() => import("@/pages/TruckShowroom"));
const LoginPage = lazy(() => import("@/pages/LoginPage"));
const AccountPage = lazy(() => import("@/pages/AccountPage"));
const ChefPanel = lazy(() => import("@/pages/ChefPanel"));
const LaunchChecklist = lazy(() => import("@/pages/LaunchChecklist"));
const StartupBudget = lazy(() => import("@/pages/StartupBudget"));
const LegalPage = lazy(() => import("@/pages/LegalPage"));
const NotFound = lazy(() => import("@/pages/NotFound"));

const RouteLoader = () => (
  <div className="min-h-screen bg-transparent text-zinc-100" role="status" aria-live="polite" aria-label="Loading page">
    <div className="border-b border-white/5 px-6 py-4">
      <div className="h-9 w-40 rounded-lg bg-white/[0.06] animate-pulse" />
    </div>
    <div className="max-w-7xl mx-auto px-6 py-12">
      <div className="h-10 w-64 max-w-full rounded-lg bg-white/[0.07] animate-pulse mb-4" />
      <div className="h-5 w-96 max-w-full rounded bg-white/[0.05] animate-pulse mb-10" />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[0, 1, 2].map((item) => (
          <div key={item} className="h-44 rounded-2xl border border-white/5 bg-white/[0.025] animate-pulse" />
        ))}
      </div>
    </div>
    <span className="sr-only">Loading page…</span>
  </div>
);

const Dashboard = () => {
  const { user, login, logout, loading, isAuthenticated } = useAuth();
  const { wallet } = useWallet();

  const categories = [
    {
      title: "Design & Build",
      desc: "Bring your truck to life",
      items: [
        { path: "/paint-shop", name: "Paint Shop", icon: Paintbrush, desc: "21 vehicles, 30 paint colors, and upgrades to buy with your capital" },
        { path: "/kitchen-builder", name: "Kitchen Builder", icon: ChefHat, desc: "Place equipment to scale and check that it fits", badge: null },
        { path: "/kitchen-outfitter", name: "Equipment Showroom", icon: Store, desc: "Browse 76 illustrated commercial products across 8 categories", badge: null },
      ],
    },
    {
      title: "Menu & Recipes",
      desc: "Perfect your offerings",
      items: [
        { path: "/signature-dish", name: "Signature Dish", icon: Utensils, desc: "Shape your hero dish: story, main ingredient, and flavors", badge: null },
        { path: "/recipe-builder", name: "Recipe Builder", icon: BookMarked, desc: "Full recipe editor with ingredient costing and step-by-step method", badge: null },
        { path: "/chef-panel", name: "Chef Panel", icon: MessagesSquare, desc: "A simulated panel reviews your menu, costs, and speed", badge: "New" },
        { path: "/scaling-prep", name: "Scaling Calculator", icon: Calculator, desc: "Ingredient matrix with batch scaling and cost-per-unit analysis", badge: null },
      ],
    },
    {
      title: "Business Planning",
      desc: "Know your numbers",
      items: [
        { path: "/break-even", name: "Break-Even Analyzer", icon: BarChart2, desc: "See how many plates cover your monthly costs", badge: null },
        { path: "/startup-budget", name: "Real Budget & Business Plan", icon: Landmark, desc: "Your own numbers, from buying the truck to opening day", badge: "Pro" },
        { path: "/target-customer", name: "Customer Profiling", icon: UserCircle, desc: "Pick who you will serve, by group, age, and income", badge: null },
        { path: "/dream-kitchen", name: "Getting Started", icon: ClipboardList, desc: "Where to begin: customers, costs, and permits", badge: null },
      ],
    },
    {
      title: "Operations",
      desc: "Run like a pro",
      items: [
        { path: "/launch-checklist", name: "Launch Checklist", icon: Rocket, desc: "Steps to check off before opening day, with a countdown", badge: "New" },
        { path: "/day-one", name: "Day One Simulator", icon: Timer, desc: "Practice rush-hour decisions and see how each one turns out", badge: null },
        { path: "/crew-quarters", name: "Crew Training", icon: School, desc: "Training checklists and a place to keep your documents", badge: null },
        { path: "/payroll", name: "Payroll Planning", icon: Banknote, desc: "Weekly crew hours and base wage estimates", badge: null },
        { path: "/paper-trail", name: "Permits Navigator", icon: Compass, desc: "Track permits and due dates. Check rules with your local offices", badge: null },
      ],
    },
  ];

  return (
    <div className="min-h-screen bg-transparent text-zinc-100" data-testid="dashboard">
      <SEO 
        title="Dashboard - Foodtruck Apollo"
        description="Your food truck command center. Design, plan, and launch your mobile food business."
        url="/dashboard"
      />

      {/* Nav */}
      <nav className="sticky top-0 z-50 smoke-bar border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-2.5 hover:opacity-80 transition-opacity">
            <div className="w-9 h-9 rounded-lg bg-[#EC5B13] flex items-center justify-center">
              <Truck className="w-5 h-5 text-white" />
            </div>
            <span className="font-heading whitespace-nowrap text-xl sm:text-2xl font-bold tracking-wide">Foodtruck Apollo</span>
          </Link>
          <div className="flex items-center gap-3">
            {loading ? (
              <div className="w-8 h-8 rounded-full bg-zinc-800 animate-pulse" />
            ) : isAuthenticated && user ? (
              <div className="flex items-center gap-3">
                <Link to="/account" data-testid="account-link" className="flex items-center gap-2.5 bg-white/5 border border-white/10 hover:border-white/30 rounded-full px-1.5 py-1 sm:pl-1 sm:pr-4" aria-label="Your account">
                  {user.picture ? (
                    <img src={user.picture} alt={user.name} className="w-7 h-7 rounded-full" />
                  ) : (
                    <div className="w-7 h-7 rounded-full bg-[#EC5B13]/20 flex items-center justify-center">
                      <User className="w-4 h-4 text-[#EC5B13]" />
                    </div>
                  )}
                  <span className="hidden max-w-32 truncate text-sm font-medium text-white sm:inline">{user.name?.split(' ')[0]}</span>
                </Link>
                <button onClick={logout} className="whitespace-nowrap text-sm text-zinc-400 hover:text-white transition-colors font-medium" data-testid="logout-btn">
                  Sign Out
                </button>
              </div>
            ) : (
              <button onClick={login} className="flex items-center gap-2 px-5 py-2.5 bg-[#EC5B13] text-[#0D0D0D] rounded-full text-sm font-semibold hover:bg-[#F2742F] transition-colors" data-testid="login-btn">
                <LogIn className="w-4 h-4" /> Sign In
              </button>
            )}
          </div>
        </div>
      </nav>

      {/* Header */}
      <div className="max-w-7xl mx-auto px-6 pt-12 pb-8">
        <h1 className="font-heading text-4xl md:text-5xl font-extrabold tracking-tight mb-2">Your Dashboard</h1>
        <p className="text-zinc-500 text-lg max-w-lg">Design, plan, and price your food truck before you spend real money.</p>
        {wallet && (
          <div className="mt-6 inline-flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl border border-[#EC5B13]/30 bg-[#EC5B13]/[0.07] px-5 py-3" data-testid="dashboard-capital">
            <Coins className="h-5 w-5 text-[#F4793B]" />
            <span className="text-sm text-zinc-300">
              {wallet.pro ? "Pro: every truck upgrade is included" : <><strong className="text-lg text-white">{wallet.balance.toLocaleString()}</strong> simulated capital to spend</>}
            </span>
            {!wallet.pro && <Link to="/paint-shop" className="text-sm font-semibold text-[#F4793B] underline">Buy truck upgrades</Link>}
          </div>
        )}
      </div>

      {/* Category Sections */}
      <div className="max-w-7xl mx-auto px-6 pb-16 space-y-12">
        {categories.map((cat, ci) => (
          <section key={ci}>
            <div className="flex items-baseline gap-3 mb-5">
              <h2 className="font-heading text-xl font-bold text-white">{cat.title}</h2>
              <span className="text-sm text-zinc-500">{cat.desc}</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {cat.items.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    data-testid={`nav-${item.name.toLowerCase().replace(/\s+/g, '-')}`}
                    className="group relative p-5 smoke rounded-2xl hover:bg-white/[0.08] hover:border-[#EC5B13]/30 transition-all"
                  >
                    {item.badge && (
                      <span className="absolute top-4 right-4 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#EC5B13]/15 text-[#F4793B] border border-[#EC5B13]/20">{item.badge}</span>
                    )}
                    <div className="w-11 h-11 rounded-xl bg-[#EC5B13]/10 flex items-center justify-center mb-4 group-hover:bg-[#EC5B13]/20 transition-colors">
                      <Icon className="w-5 h-5 text-[#EC5B13]" />
                    </div>
                    <h3 className="font-heading text-base font-bold text-white mb-1.5 group-hover:text-[#EC5B13] transition-colors">{item.name}</h3>
                    <p className="text-zinc-500 text-sm leading-relaxed">{item.desc}</p>
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      {/* Footer */}
      <div className="max-w-7xl mx-auto px-6 pb-12">
        <div className="border-t border-white/5 pt-8 flex items-center justify-between text-xs text-zinc-500">
          <p>&copy; {new Date().getFullYear()} Blue Collar Apps Co.</p>
          <div className="flex items-center gap-4">
            <Link to="/" className="hover:text-white transition-colors">Home</Link>
            <Link to="/pricing" className="hover:text-white transition-colors">Pricing</Link>
            <LegalLinks />
          </div>
        </div>
      </div>
    </div>
  );
};

const AppContent = () => {
  return (
    <Suspense fallback={<RouteLoader />}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/dream-kitchen" element={<DreamKitchen />} />
        <Route path="/day-one" element={<DayOneSimulator />} />
        <Route path="/signature-dish" element={<SignatureDishDeveloper />} />
        <Route path="/crew-quarters" element={<CrewQuartersTraining />} />
        <Route path="/payroll" element={<PayrollPlanning />} />
        <Route path="/scaling-prep" element={<ScalingPrepCalculator />} />
        <Route path="/paper-trail" element={<PaperTrailPermits />} />
        <Route path="/break-even" element={<BreakEvenAnalyzer />} />
        <Route path="/target-customer" element={<TargetCustomerProfiling />} />
        <Route path="/recipe-builder" element={<RecipeBuilder />} />
        <Route path="/paint-shop" element={<PaintShop />} />
        <Route path="/kitchen-builder" element={<KitchenBuilder />} />
        <Route path="/kitchen-outfitter" element={<KitchenOutfitter />} />
        <Route path="/pricing" element={<PricingPage />} />
        <Route path="/truck-showroom" element={<TruckShowroom />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/account" element={<AccountPage />} />
        <Route path="/chef-panel" element={<ChefPanel />} />
        <Route path="/launch-checklist" element={<LaunchChecklist />} />
        <Route path="/startup-budget" element={<StartupBudget />} />
        <Route path="/privacy" element={<LegalPage document="privacy" />} />
        <Route path="/terms" element={<LegalPage document="terms" />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      <PhoneNav />
    </Suspense>
  );
};

function App() {
  return (
    <div className="dark">
      <Toaster 
        position="top-center"
        mobileOffset={{ top: 80 }}
        richColors 
        closeButton
        theme="dark"
        toastOptions={{
          style: {
            background: '#1c252e',
            border: '1px solid rgba(255,255,255,0.14)',
            color: '#fff',
          },
        }}
      />
      <BrowserRouter>
        <AuthProvider>
          <ErrorBoundary>
            <AppContent />
          </ErrorBoundary>
        </AuthProvider>
      </BrowserRouter>
    </div>
  );
}

export default App;
