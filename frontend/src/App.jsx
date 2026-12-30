import React, { lazy, Suspense } from "react";
import "@/App.css";
import { BrowserRouter, Navigate, Outlet, Routes, Route, useLocation } from "react-router-dom";
import { Toaster } from "sonner";
import { AskHost } from "@/components/Ask";
import ErrorBoundary from "@/components/ErrorBoundary";
import PhoneNav from "@/components/PhoneNav";
import ScrollManager from "@/components/ScrollManager";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { signInPath } from "@/lib/nextPath.mjs";

// Keep the landing page eager for the first paint; load tools on demand.
import LandingPage from "@/pages/LandingPage";
const Dashboard = lazy(() => import("@/pages/Dashboard"));
const SectionPage = lazy(() => import("@/pages/SectionPage"));
const DayOneSimulator = lazy(() => import("@/pages/DayOneSimulator"));
const SignatureDishDeveloper = lazy(() => import("@/pages/SignatureDishDeveloper"));
const CrewQuartersTraining = lazy(() => import("@/pages/CrewQuartersTraining"));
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
    <div className="smoke-bar h-16 border-b border-white/10 px-4 py-3">
      <div className="h-9 w-40 animate-pulse rounded-lg bg-white/[0.06]" />
    </div>
    <div className="mx-auto max-w-3xl px-4 py-10">
      <div className="mb-4 h-10 w-64 max-w-full animate-pulse rounded-lg bg-white/[0.07]" />
      <div className="mb-8 h-5 w-96 max-w-full animate-pulse rounded bg-white/[0.05]" />
      {[0, 1, 2].map((item) => (
        <div key={item} className="mb-3 h-20 animate-pulse rounded-2xl border border-white/5 bg-white/[0.025]" />
      ))}
    </div>
    <span className="sr-only">Loading page…</span>
  </div>
);

// Once selling is on, the free day needs an account to start its clock. Work already on this device
// moves into the account after signing up.
const NeedsAccount = () => {
  const { user, loading, service, authError, sessionEnded } = useAuth();
  const { pathname, search } = useLocation();
  if (!loading && service.shop && !user && !authError) return <Navigate to={signInPath(pathname + search, !sessionEnded)} replace />;
  return <Outlet />;
};

const AppContent = () => {
  return (
    <Suspense fallback={<RouteLoader />}>
      <ScrollManager />
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route element={<NeedsAccount />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/build" element={<SectionPage key="build" id="build" />} />
          <Route path="/menu" element={<SectionPage key="menu" id="menu" />} />
          <Route path="/money" element={<SectionPage key="money" id="money" />} />
          <Route path="/launch" element={<SectionPage key="launch" id="launch" />} />
          <Route path="/dream-kitchen" element={<Navigate to="/dashboard" replace />} />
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
          <Route path="/chef-panel" element={<ChefPanel />} />
          <Route path="/launch-checklist" element={<LaunchChecklist />} />
          <Route path="/startup-budget" element={<StartupBudget />} />
        </Route>
        <Route path="/pricing" element={<PricingPage />} />
        <Route path="/truck-showroom" element={<TruckShowroom />} />
        <Route path="/login" element={<main><LoginPage /></main>} />
        <Route path="/account" element={<AccountPage />} />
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
      {/* At the bottom, so a message never covers a header button. On phones it clears the menu bar. */}
      <Toaster
        position="bottom-center"
        offset={{ bottom: "calc(5rem + var(--save-bar) + env(safe-area-inset-bottom))" }}
        mobileOffset={{ bottom: "calc(4.75rem + var(--save-bar) + env(safe-area-inset-bottom))", left: 12, right: 12 }}
        richColors
        closeButton
        theme="dark"
        toastOptions={{
          actionButtonStyle: { background: '#EC5B13', color: '#0D0D0D', height: 44, minWidth: 72, justifyContent: 'center', fontSize: 14, fontWeight: 700 },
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
          <AskHost />
        </AuthProvider>
      </BrowserRouter>
    </div>
  );
}

export default App;
