import React, { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Truck, Eye, EyeOff, Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import SEO from "@/components/SEO";
import RecoveryCode from "@/components/RecoveryCode";
import { apiClient } from "@/lib/api";

const COPY = {
  login: { title: "Sign In", action: "Sign In", busy: "Signing in…" },
  register: { title: "Create Account", action: "Create Account", busy: "Creating account…" },
  reset: { title: "Reset Password", action: "Set New Password", busy: "Saving…" },
};

const LoginPage = () => {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [newCode, setNewCode] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const navigate = useNavigate();
  const { completeSignIn } = useAuth();

  const switchMode = (next) => {
    setMode(next);
    setError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const { recovery_code: freshCode, ...userData } = mode === "login"
        ? await apiClient.login({ email, password })
        : mode === "register"
          ? await apiClient.register({ email, password, name })
          : await apiClient.resetPassword({ email, recovery_code: recoveryCode, new_password: password });

      completeSignIn({ ...userData, has_recovery_code: Boolean(freshCode) || undefined });
      if (freshCode) setNewCode(freshCode);
      else navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(err.message || "Unable to sign in. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0a0d14] flex flex-col items-center justify-center px-4">
      <SEO
        title={`${COPY[mode].title} — Foodtruck Apollo`}
        description="Sign in or create your Foodtruck Apollo account."
        url="/login"
      />

      <h1 className="sr-only">
        {COPY[mode].title}
      </h1>

      {/* Logo */}
      <Link to="/" className="flex items-center gap-2.5 mb-10 hover:opacity-80 transition-opacity">
        <div className="w-10 h-10 rounded-xl bg-[#EC5B13] flex items-center justify-center">
          <Truck className="w-5 h-5 text-white" />
        </div>
        <span className="font-heading text-xl font-bold tracking-tight text-white">
          Foodtruck Apollo
        </span>
      </Link>

      {/* Card */}
      <div className="w-full max-w-md rounded-2xl border border-white/8 bg-white/[0.03] p-8">

        {newCode ? (
          <RecoveryCode code={newCode} onDone={() => navigate("/dashboard", { replace: true })} />
        ) : (<>
        {/* Tab switcher */}
        <div className="flex rounded-xl bg-white/[0.04] p-1 mb-8">
          <button
            type="button"
            onClick={() => switchMode("login")}
            aria-pressed={mode === "login"}
            disabled={loading}
            className={`flex-1 py-2 text-sm font-semibold rounded-lg transition-all ${
              mode === "login"
                ? "bg-[#EC5B13] text-[#0D0D0D]"
                : "text-zinc-500 hover:text-zinc-300"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => switchMode("register")}
            aria-pressed={mode === "register"}
            disabled={loading}
            className={`flex-1 py-2 text-sm font-semibold rounded-lg transition-all ${
              mode === "register"
                ? "bg-[#EC5B13] text-[#0D0D0D]"
                : "text-zinc-500 hover:text-zinc-300"
            }`}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" aria-busy={loading}>

          {/* Name — register only */}
          {mode === "register" && (
            <div className="space-y-1.5">
              <label htmlFor="auth-name" className="text-xs font-medium text-zinc-400 uppercase tracking-wider">
                Full Name
              </label>
              <input
                id="auth-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Jane Smith"
                required
                autoComplete="name"
                className="w-full bg-white/[0.04] border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-[#EC5B13]/60 focus:bg-white/[0.06] transition-all"
              />
            </div>
          )}

          {/* Email */}
          <div className="space-y-1.5">
            <label htmlFor="auth-email" className="text-xs font-medium text-zinc-400 uppercase tracking-wider">
              Email
            </label>
            <input
              id="auth-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
              autoComplete="email"
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "auth-error" : undefined}
              className="w-full bg-white/[0.04] border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-[#EC5B13]/60 focus:bg-white/[0.06] transition-all"
            />
          </div>

          {/* Recovery code, reset only */}
          {mode === "reset" && (
            <div className="space-y-1.5">
              <label htmlFor="auth-recovery" className="text-xs font-medium text-zinc-400 uppercase tracking-wider">
                Recovery Code
              </label>
              <input
                id="auth-recovery"
                type="text"
                value={recoveryCode}
                onChange={(e) => setRecoveryCode(e.target.value)}
                placeholder="ABCDE-FGHJK-LMNPQ-RSTUV"
                required
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                className="w-full bg-white/[0.04] border border-white/10 rounded-xl px-4 py-3 text-sm font-mono text-white placeholder-zinc-600 focus:outline-none focus:border-[#EC5B13]/60"
              />
              <p className="text-xs text-zinc-500">You saved this when you made your account.</p>
            </div>
          )}

          {/* Password */}
          <div className="space-y-1.5">
            <label htmlFor="auth-password" className="text-xs font-medium text-zinc-400 uppercase tracking-wider">
              {mode === "reset" ? "New Password" : "Password"}
            </label>
            <div className="relative">
              <input
                id="auth-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                minLength={mode === "login" ? undefined : 8}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? "auth-error" : undefined}
                className="w-full bg-white/[0.04] border border-white/10 rounded-xl px-4 py-3 pr-11 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-[#EC5B13]/60 focus:bg-white/[0.06] transition-all"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 w-10 h-10 inline-flex items-center justify-center text-zinc-500 hover:text-zinc-300 transition-colors"
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Error */}
          {error && (
            <div id="auth-error" role="alert" aria-live="assertive" className="rounded-xl bg-red-500/10 border border-red-500/20 px-4 py-3 text-sm text-red-400">
              {error}
            </div>
          )}

          {/* Submit */}
          <button
            type="submit"
            disabled={loading}
            className="w-full mt-2 flex items-center justify-center gap-2 py-3 rounded-xl bg-[#EC5B13] text-[#0D0D0D] text-sm font-semibold hover:bg-[#F2742F] disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                {COPY[mode].busy}
              </>
            ) : COPY[mode].action}
          </button>
        </form>
        <button
          type="button"
          disabled={loading}
          onClick={() => switchMode(mode === "reset" ? "login" : "reset")}
          className="mt-4 min-h-[44px] w-full text-sm text-zinc-400 hover:text-white transition-colors"
          data-testid="forgot-password-btn"
        >
          {mode === "reset" ? "Back to sign in" : "Forgot your password?"}
        </button>
        {mode === "register" && (
          <p className="mt-2 text-center text-xs text-zinc-500">
            By creating an account you agree to the <Link to="/terms" className="underline">terms</Link> and <Link to="/privacy" className="underline">privacy policy</Link>.
          </p>
        )}
        </>)}
      </div>

      {/* Back link */}
      <Link
        to="/"
        className="mt-6 text-sm text-zinc-500 hover:text-zinc-400 transition-colors"
      >
        ← Back to home
      </Link>
    </div>
  );
};

export default LoginPage;
