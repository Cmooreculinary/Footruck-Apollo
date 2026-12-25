import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import PageShell, { cardClass, fieldClass, primaryButton, secondaryButton } from "@/components/PageShell";
import RecoveryCode from "@/components/RecoveryCode";
import { useAuth } from "@/contexts/AuthContext";
import { apiClient } from "@/lib/api";

const PasswordForm = ({ action, danger = false, newPassword = false, confirmText, onSubmit }) => {
  const [password, setPassword] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const field = action.toLowerCase().replace(/\W+/g, "-");

  const submit = async (event) => {
    event.preventDefault();
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true);
    setError("");
    try {
      await onSubmit(password, next);
      setPassword("");
      setNext("");
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
      <label className="block flex-1 text-sm text-zinc-400">
        {newPassword ? "Current password" : "Your password"}
        <input type="password" required autoComplete="current-password" className={`${fieldClass} mt-1`} value={password} onChange={(event) => setPassword(event.target.value)} data-testid={`${field}-password`} />
      </label>
      {newPassword && (
        <label className="block flex-1 text-sm text-zinc-400">
          New password (8 or more characters)
          <input type="password" required minLength={8} autoComplete="new-password" className={`${fieldClass} mt-1`} value={next} onChange={(event) => setNext(event.target.value)} data-testid={`${field}-new`} />
        </label>
      )}
      <button type="submit" disabled={busy} className={danger ? `${secondaryButton} border-red-500/50 text-red-300` : primaryButton} data-testid={`${field}-btn`}>
        {busy ? "Working…" : action}
      </button>
      {error && <p role="alert" className="w-full text-sm text-red-400">{error}</p>}
    </form>
  );
};

const Section = ({ title, text, children }) => (
  <section className={cardClass}>
    <h2 className="font-heading text-lg font-bold text-white">{title}</h2>
    <p className="mt-1 text-sm text-zinc-400">{text}</p>
    {children}
  </section>
);

const AccountPage = () => {
  const { user, loading, checkAuth, forgetUser } = useAuth();
  const navigate = useNavigate();
  const [code, setCode] = useState("");

  const download = async () => {
    try {
      const data = await apiClient.exportAccount();
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
      link.download = "foodtruck-apollo-my-data.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    } catch (error) {
      toast.error("Download failed", { description: error.message });
    }
  };

  if (loading) return <PageShell title="Account" path="/account"><p role="status">Loading…</p></PageShell>;
  if (!user) {
    return (
      <PageShell title="Account" path="/account">
        <p><Link className="text-[#F4793B] underline" to="/login">Sign in</Link> to manage your account.</p>
      </PageShell>
    );
  }

  return (
    <PageShell title="Account" intro={`Signed in as ${user.email}`} path="/account">
      <Section
        title="Recovery code"
        text={user.has_recovery_code
          ? "You have one. If you lost it, make a new one and the old one stops working."
          : "You do not have one yet. Without it, a forgotten password cannot be reset."}
      >
        {code
          ? <div className="mt-4"><RecoveryCode code={code} onDone={() => { setCode(""); checkAuth(); }} /></div>
          : <PasswordForm action="Make a new code" onSubmit={async (password) => setCode((await apiClient.createRecoveryCode(password)).recovery_code)} />}
      </Section>
      <Section title="Change password" text="This also signs out your other phones and computers.">
        <PasswordForm action="Change password" newPassword onSubmit={async (password, next) => toast.success((await apiClient.changePassword(password, next)).message)} />
      </Section>
      <Section title="Sign out everywhere else" text="Use this if you lost a phone or signed in on someone else's computer.">
        <PasswordForm action="Sign out other devices" onSubmit={async (password) => toast.success((await apiClient.signOutEverywhere(password)).message)} />
      </Section>
      <Section title="Download my data" text="One file with everything you have saved.">
        <button type="button" className={`${secondaryButton} mt-4`} onClick={download} data-testid="export-data-btn">Download</button>
      </Section>
      <Section title="Delete my account" text="This erases your trucks, recipes, plans and files, and ends any paid plan right away. It cannot be undone.">
        <PasswordForm
          action="Delete my account" danger
          confirmText="Delete your account and everything in it? This cannot be undone."
          onSubmit={async (password) => {
            const result = await apiClient.deleteAccount(password);
            navigate("/", { replace: true });
            forgetUser();
            toast.success(result.message);
          }}
        />
      </Section>
    </PageShell>
  );
};

export default AccountPage;
