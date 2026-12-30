import React, { useCallback, useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { Truck, Eye, EyeOff, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { ask } from "@/components/Ask";
import Dialog from "@/components/Dialog";
import LegalText from "@/components/LegalText";
import MoveWork from "@/components/MoveWork";
import { fieldClass, primaryButton, secondaryButton } from "@/components/PageShell";
import SEO from "@/components/SEO";
import RecoveryCode from "@/components/RecoveryCode";
import SupportLink from "@/components/SupportLink";
import { overlaysClosed } from "@/hooks/useBackToClose";
import { LEGAL, LEGAL_DRAFT } from "@/config/legal";
import { apiClient } from "@/lib/api";
import { deviceStore } from "@/lib/deviceStore.mjs";
import { drafts } from "@/lib/drafts.mjs";
import { HOME_AFTER_SIGN_IN, safeNext } from "@/lib/nextPath.mjs";
import { moveDeviceWork } from "@/lib/moveWork.mjs";
import { pendingRecovery } from "@/lib/recoveryPending.mjs";

const COPY = {
  login: { title: "Sign In", action: "Sign In", busy: "Signing in…" },
  register: { title: "Create Account", action: "Create Account", busy: "Creating account…" },
  reset: { title: "Reset Password", action: "Set New Password", busy: "Saving…" },
};

// The first thing wrong with the form, as a sentence that names the field.
const firstProblem = (mode, { name, email, recoveryCode, password }) => {
  if (mode === "register" && !name.trim()) return ["name", "Enter your name."];
  if (!email.trim()) return ["email", "Enter your email address."];
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return ["email", "Email: enter a full email address, like name@example.com."];
  if (mode === "reset" && !recoveryCode.trim()) return ["recovery", "Enter your recovery code."];
  if (!password) return ["password", "Enter your password."];
  if (mode !== "login" && password.length < 8) return ["password", "Password must be at least 8 characters."];
  return null;
};

const deviceHasWork = () => {
  try { return deviceStore.hasWork(); } catch { return false; }
};

// Work saved here without an account may be someone else's: it never moves without being asked about.
const askWhose = async () => {
  const mine = await ask({
    title: "Work on this device", text: "This device has work saved without an account. Is it yours?",
    yes: "Yes, move it to my account", no: "No, leave it here",
  });
  await overlaysClosed();
  return mine;
};

const Field = ({ id, label, hint, error, children }) => (
  <div>
    <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-zinc-200">{label}</label>
    {children}
    {hint && <p id={`${id}-hint`} className="mt-1 text-xs text-zinc-400">{hint}</p>}
    {error && <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-red-300">{error}</p>}
  </div>
);

const Frame = ({ title, help = true, children }) => (
  <div className="flex min-h-screen flex-col items-center justify-center bg-transparent px-4 py-8 text-zinc-100">
    <SEO title={`${title} — Foodtruck Apollo`} description="Sign in or create your Foodtruck Apollo account." url="/login" />
    <h1 className="sr-only">{title}</h1>
    <Link to="/" className="mb-6 flex min-h-[44px] items-center gap-2.5 hover:opacity-80">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EC5B13]"><Truck className="h-5 w-5 text-[#0D0D0D]" /></span>
      <span className="font-heading text-xl font-bold tracking-tight text-white">Foodtruck Apollo</span>
    </Link>
    <div className="smoke w-full max-w-md rounded-2xl p-5 sm:p-8">{children}</div>
    {help && <SupportLink className="mt-4" />}
  </div>
);

const LoginPage = () => {
  const [params] = useSearchParams();
  const next = safeNext(params.get("next"));
  const [mode, setMode] = useState(params.get("new") === "1" ? "register" : "login");
  const [values, setValues] = useState({ name: "", email: "", recoveryCode: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(null); // [field, sentence]
  const [reading, setReading] = useState(null); // "terms" or "privacy", over the form so nothing typed is lost
  const [pending, setPending] = useState(() => pendingRecovery.get());
  // Set once this screen has signed someone in: what it is still doing before sending them on.
  const [after, setAfter] = useState(null); // { next, newAccount, step: "leave" | "move" }

  const navigate = useNavigate();
  const { user, loading, service, authError, completeSignIn, checkAuth } = useAuth();

  const goBack = params.get("next") && !service.shop;

  const switchMode = (nextMode) => {
    // The password that did not work is not the new one.
    if (nextMode === "reset" || mode === "reset") setValues((now) => ({ ...now, password: "" }));
    setMode(nextMode);
    setProblem(null);
  };
  const readLink = (document, words) => (
    <button type="button" onClick={() => setReading(document)} className="inline-flex min-h-[44px] items-center underline" data-testid={`read-${document}`}>{words}</button>
  );

  const field = (key, id) => ({
    id,
    value: values[key],
    onChange: (event) => {
      setValues((now) => ({ ...now, [key]: event.target.value }));
      setProblem(null);
    },
  });
  const flag = (name, id, hint) => ({
    "aria-invalid": problem?.[0] === name,
    "aria-describedby": [hint && `${id}-hint`, problem?.[0] === name && `${id}-error`].filter(Boolean).join(" ") || undefined,
  });
  const errorFor = (name) => (problem?.[0] === name ? problem[1] : "");

  const handleSubmit = async (event) => {
    event.preventDefault();
    const found = firstProblem(mode, values);
    setProblem(found);
    if (found) {
      document.getElementById(`auth-${found[0]}`)?.focus();
      return;
    }
    setBusy(true);
    const { name, email, password, recoveryCode } = values;
    try {
      const { recovery_code: code, ...account } = mode === "login"
        ? await apiClient.login({ email: email.trim(), password })
        : mode === "register"
          ? await apiClient.register({ email: email.trim(), password, name: name.trim() })
          : await apiClient.resetPassword({ email: email.trim(), recovery_code: recoveryCode, new_password: password });

      const newAccount = mode === "register";
      const entry = code ? { code, userId: account.user_id, next, newAccount, wasReset: mode === "reset", mine: false } : null;
      if (entry) pendingRecovery.set(entry); // kept before the question, in case the page is closed during it
      const waiting = deviceHasWork() || drafts.unsaved("device").length > 0;
      const mine = waiting && await askWhose();
      const move = mine && deviceHasWork();
      if (entry) {
        pendingRecovery.set({ ...entry, mine });
        setPending({ ...entry, mine });
      }
      setAfter({ next, newAccount, step: !code && move ? "move" : "leave" });
      completeSignIn({ ...account, has_recovery_code: Boolean(code) || undefined }, { takeDrafts: mine || !waiting });
      // While they write the code down, the work moves. Anything that needs a choice is asked next.
      if (code && move) {
        moveDeviceWork(apiClient, deviceStore, { newAccount }).then((result) => {
          if (result.moved.length && !result.failed.length) toast.success("Your work from this device is now in your account");
        }).catch(() => {}); // Still on the device, and tried again after "I saved it".
      }
      else if (!move && !code) navigate(next, { replace: true });
    } catch (error) {
      setProblem(["form", error.message || "That did not work. Please try again."]);
    } finally {
      setBusy(false);
    }
  };

  const codeSaved = () => {
    const goal = pending.next || HOME_AFTER_SIGN_IN;
    pendingRecovery.clear();
    setPending(null);
    const move = Boolean(user) && Boolean(pending.mine) && deviceHasWork();
    // Remembered first, so the "already signed in" redirect below goes to the same place.
    setAfter({ next: goal, newAccount: pending.newAccount, step: move ? "move" : "leave" });
    if (!move) navigate(goal, { replace: true });
  };

  const goOn = useCallback(() => navigate(after?.next || next, { replace: true }), [navigate, after, next]);

  if (pending && (!user || user.user_id === pending.userId)) {
    return <Frame title="Save your recovery code"><RecoveryCode code={pending.code} replaced={pending.wasReset && "Your password is changed."} onDone={codeSaved} /></Frame>;
  }
  if (after?.step === "move") {
    return <Frame title="Your saved work"><MoveWork newAccount={after.newAccount} onDone={goOn} /></Frame>;
  }
  if (loading) {
    return <Frame title={COPY[mode].title}><p role="status" className="text-center text-zinc-300">Checking…</p></Frame>;
  }
  if (user) return <Navigate to={after?.next || next} replace />;
  if (!service.accounts) {
    return (
      <Frame title={authError ? "Server not reached" : "Accounts are not open yet"}>
        <div className="space-y-4" data-testid="accounts-closed">
          <h2 className="font-heading text-2xl font-bold text-white">{authError ? "We could not reach the server" : "Accounts are not open yet"}</h2>
          <p className="text-zinc-300">
            {authError
              ? "You are not signed out. Check your connection, then try again."
              : "You do not need one. Everything you save is kept on this device, in this browser."}
          </p>
          <div className="flex flex-wrap gap-3">
            <Link to={next} className={primaryButton}>Go back</Link>
            <button type="button" className={secondaryButton} onClick={checkAuth}>Try again</button>
          </div>
        </div>
      </Frame>
    );
  }

  return (
    <Frame title={COPY[mode].title} help={mode !== "reset"}>
      <div className="mb-6 flex rounded-xl bg-white/[0.04] p-1">
        {["login", "register"].map((tab) => (
          <button
            key={tab} type="button" onClick={() => switchMode(tab)} aria-pressed={mode === tab} disabled={busy}
            className={`min-h-[44px] flex-1 whitespace-nowrap rounded-lg px-2 text-sm font-semibold ${mode === tab ? "bg-[#EC5B13] text-[#0D0D0D]" : "text-zinc-300 hover:text-white"}`}
          >
            {COPY[tab].title}
          </button>
        ))}
      </div>

      {mode === "reset" && (
        <p className="mb-4 text-sm text-zinc-300">
          Use the recovery code you saved when you made your account. Without that code nobody can open the account, us included.{" "}
          <SupportLink className="underline" />
        </p>
      )}

      {mode === "register" && service.shop && (
        <p className="mb-4 text-sm text-zinc-300" data-testid="free-day">Everything is free for 24 hours, starting when you make your account. No card needed.</p>
      )}

      {mode === "register" && deviceHasWork() && (
        <p className="mb-4 text-sm text-zinc-300" data-testid="work-comes-along">There is work saved on this device. We will ask before it goes into your account.</p>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4" aria-busy={busy}>
        {mode === "register" && (
          <Field id="auth-name" label="Your name" error={errorFor("name")}>
            <input {...field("name", "auth-name")} {...flag("name", "auth-name")} type="text" autoComplete="name" maxLength={120} className={fieldClass} />
          </Field>
        )}

        <Field id="auth-email" label="Email" error={errorFor("email")}>
          <input {...field("email", "auth-email")} {...flag("email", "auth-email")} type="email" autoComplete="email" maxLength={254} className={fieldClass} />
        </Field>

        {mode === "reset" && (
          <Field id="auth-recovery" label="Recovery code" hint="Four groups of five letters and numbers." error={errorFor("recovery")}>
            <input {...field("recoveryCode", "auth-recovery")} {...flag("recovery", "auth-recovery", true)} type="text" maxLength={100} autoComplete="off" autoCapitalize="characters" spellCheck={false} className={`${fieldClass} font-mono`} />
          </Field>
        )}

        <Field
          id="auth-password" label={mode === "reset" ? "New password" : "Password"}
          hint={mode === "login" ? "" : "At least 8 characters."} error={errorFor("password")}
        >
          <div className="relative">
            <input
              {...field("password", "auth-password")} {...flag("password", "auth-password", mode !== "login")}
              type={showPassword ? "text" : "password"} autoComplete={mode === "login" ? "current-password" : "new-password"}
              className={`${fieldClass} pr-12`}
            />
            <button
              type="button" onClick={() => setShowPassword((shown) => !shown)}
              className="absolute right-0 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center text-zinc-300 hover:text-white"
              aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword}
            >
              {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
            </button>
          </div>
        </Field>

        {errorFor("form") && (
          <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200" data-testid="auth-error">
            {errorFor("form")}
          </div>
        )}

        <button type="submit" disabled={busy} className={`${primaryButton} w-full`}>
          {busy ? <><Loader2 className="h-4 w-4 animate-spin" />{COPY[mode].busy}</> : COPY[mode].action}
        </button>
      </form>

      <button
        type="button" disabled={busy} onClick={() => switchMode(mode === "reset" ? "login" : "reset")}
        className="mt-3 min-h-[44px] w-full text-sm text-zinc-300 underline hover:text-white" data-testid="forgot-password-btn"
      >
        {mode === "reset" ? "Back to sign in" : "Forgot your password?"}
      </button>
      {mode === "register" && (
        <p className="mt-2 text-center text-sm text-zinc-400" data-testid="legal-line">
          {LEGAL_DRAFT ? "Still drafts, read them first:" : "By creating an account you agree to the"} {readLink("terms", "terms")} and {readLink("privacy", "privacy policy")}.
        </p>
      )}
      <p className="mt-2 text-center">
        {/* With selling on, most tools would only send them back here. */}
        <Link to={goBack ? next : "/"} className="inline-flex min-h-[44px] items-center text-sm text-zinc-300 hover:text-white">
          {goBack ? "← Go back without signing in" : "← Back to home"}
        </Link>
      </p>
      <Dialog open={Boolean(reading)} onClose={() => setReading(null)} title={reading ? LEGAL[reading].title : ""}>
        {reading && <LegalText document={reading} heading="h3" />}
      </Dialog>
    </Frame>
  );
};

export default LoginPage;
