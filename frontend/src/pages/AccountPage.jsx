import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import PageShell, { cardClass, fieldClass, primaryButton, secondaryButton } from "@/components/PageShell";
import { ask } from "@/components/Ask";
import MoveWork from "@/components/MoveWork";
import RecoveryCode from "@/components/RecoveryCode";
import { useAuth } from "@/contexts/AuthContext";
import { apiClient } from "@/lib/api";
import { deviceStore, restoreQuestion } from "@/lib/deviceStore.mjs";
import { draftPaths, drafts } from "@/lib/drafts.mjs";
import { TOOLS } from "@/config/tools";
import { signInPath } from "@/lib/nextPath.mjs";
import { listWork } from "@/lib/moveWork.mjs";
import { pendingRecovery } from "@/lib/recoveryPending.mjs";
import { saveFile, saveJson } from "@/lib/saveFile";

const readCopy = (file) => {
  if (file.size > 40_000_000) throw new Error("That file is too large to be a Foodtruck Apollo copy, so nothing was changed.");
  return file.text();
};

// What is on this device, or why it cannot be read. unsaved: tools with changes typed without an account.
const readDevice = () => {
  const paths = draftPaths(drafts.unsaved("device"));
  const unsaved = TOOLS.filter((tool) => paths.includes(tool.path));
  try {
    return { items: listWork(deviceStore.read()), hasWork: deviceStore.hasWork(), unsaved, error: "" };
  } catch (error) {
    return { items: [], hasWork: false, unsaved, error: error.message };
  }
};

const UnsavedTools = ({ tools }) => (
  <ul className="mt-1 flex flex-wrap gap-x-4">
    {tools.map((tool) => (
      <li key={tool.path}><Link to={tool.path} className="inline-flex min-h-[44px] items-center font-semibold text-[#F4793B] underline">{tool.name}</Link></li>
    ))}
  </ul>
);

const eraseDevice = async (owners) => {
  if (!await ask({ title: "Erase your work?", text: "Everything saved on this device goes away. This cannot be undone.", yes: "Erase it", no: "Keep it" })) return false;
  try {
    deviceStore.erase();
    owners.forEach((owner) => drafts.clear(owner));
    localStorage.removeItem("apollo.truck");
    toast.success("Erased from this device");
    return true;
  } catch (error) {
    toast.error("Not erased", { description: error.message });
    return false;
  }
};

const DeviceList = ({ items }) => (
  <ul className="mt-3 divide-y divide-white/10 text-sm" data-testid="device-work">
    {items.map((item) => (
      <li key={item.id} className="py-2">
        <span className="block break-words font-semibold text-zinc-100">{item.label}</span>
        <span className="block break-words text-zinc-400">{item.detail}</span>
      </li>
    ))}
  </ul>
);

const PasswordForm = ({ action, danger = false, newPassword = false, confirm, onSubmit }) => {
  const [password, setPassword] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const field = action.toLowerCase().replace(/\W+/g, "-");

  const submit = async (event) => {
    event.preventDefault();
    if (confirm && !await ask(confirm)) return;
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
      <button type="submit" disabled={busy} className={danger ? `${secondaryButton} !border-red-500/50 !text-red-300` : primaryButton} data-testid={`${field}-btn`}>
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

const SignedOut = () => {
  const { service, sessionEnded, lastOwner } = useAuth();
  const [device, setDevice] = useState(readDevice);
  const picker = useRef(null);
  const owners = ["device", ...(lastOwner ? [lastOwner] : [])];

  const download = () => {
    try {
      saveFile("foodtruck-apollo-copy.json", device.error ? deviceStore.raw() || "" : JSON.stringify(deviceStore.backup(), null, 2));
    } catch (error) {
      toast.error("Download failed", { description: error.message });
    }
  };

  const restore = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const contents = await readCopy(file);
      const question = restoreQuestion(contents, device.hasWork);
      if (question && !await ask(question)) return;
      const { skipped } = deviceStore.restore(contents);
      setDevice(readDevice());
      toast.success("Your copy is back on this device", skipped ? { description: `Items that could not be read: ${skipped}.` } : undefined);
    } catch (error) {
      toast.error("Not restored", { description: error.message });
    }
  };

  return (
    <>
      {sessionEnded && <p role="alert" className="rounded-xl border border-[#EC5B13]/40 bg-[#EC5B13]/10 p-4">You were signed out. Sign in again.</p>}
      <section className={cardClass}>
        {service.accounts ? (
          <>
            <p className="text-zinc-300">Sign in to keep your work in an account and open it on any phone or computer.</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link to={signInPath("/account")} className={primaryButton} data-testid="account-sign-in">Sign in</Link>
              <Link to={signInPath("/account", true)} className={secondaryButton}>Create account</Link>
            </div>
          </>
        ) : <p className="text-zinc-300">Accounts are not open yet. Everything you save is kept on this device, in this browser.</p>}
      </section>
      <Section title="Saved on this device" text="Clearing this browser's data erases it, so keep a copy.">
        {device.error
          ? <p role="alert" className="mt-3 text-sm text-red-300">{device.error}</p>
          : device.items.length ? <DeviceList items={device.items} /> : <p className="mt-3 text-sm text-zinc-300">Nothing yet.</p>}
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" className={secondaryButton} onClick={download} disabled={!device.hasWork && !device.error} data-testid="device-download-btn">Download a copy</button>
          <button type="button" className={secondaryButton} onClick={() => picker.current.click()} data-testid="device-restore-btn">Restore from a copy</button>
          <input ref={picker} type="file" accept="application/json,.json" className="hidden" onChange={restore} aria-label="Choose a copy to restore" data-testid="device-restore-input" />
        </div>
        <p className="mt-2 text-xs text-zinc-400">The copy is for restoring your work here. It is not meant for reading.</p>
        {device.unsaved.length > 0 && (
          <div className="mt-3 rounded-lg border border-[#EC5B13]/50 p-3 text-sm text-zinc-200" data-testid="unsaved-note">
            <p>You have changes that are not saved yet. The copy leaves them out. Open these and save first:</p>
            <UnsavedTools tools={device.unsaved} />
          </div>
        )}
        {(device.hasWork || device.error || device.unsaved.length > 0) && (
          <button type="button" className={`${secondaryButton} mt-4 !border-red-500/50 !text-red-300`} onClick={async () => { if (await eraseDevice(owners)) setDevice(readDevice()); }} data-testid="device-erase-btn">
            Erase my work from this device
          </button>
        )}
      </Section>
    </>
  );
};

// Work saved while signed out, or restored from a copy, that has not reached the account yet.
const LeftOnDevice = ({ startMoving = false }) => {
  const { user } = useAuth();
  const [device, setDevice] = useState(readDevice);
  const [moving, setMoving] = useState(startMoving);
  if (!moving && !device.hasWork && !device.unsaved.length) return null;
  // Changes the account also has unsaved work for do not move, so say why they are still here.
  const clashPaths = draftPaths(drafts.clashes("device", user.user_id));
  const clashNames = TOOLS.filter((tool) => clashPaths.includes(tool.path)).map((tool) => tool.name);
  // Asking for the work to be moved says it is theirs, so what was not saved yet comes too.
  const move = () => {
    drafts.move("device", user.user_id);
    setMoving(true);
  };
  return (
    <Section title="Work still on this device" text="This was made while you were signed out. It is not in your account yet.">
      {moving ? (
        <div className="mt-4"><MoveWork onDone={() => { setMoving(false); setDevice(readDevice()); }} /></div>
      ) : (
        <>
          <DeviceList items={device.items} />
          {device.unsaved.length > 0 && <p className="mt-3 text-sm text-zinc-300">Changes not saved yet: {device.unsaved.map((tool) => tool.name).join(", ")}.</p>}
          {clashNames.length > 0 && <p className="mt-3 text-sm text-zinc-300">Your account already has unsaved changes in {clashNames.join(", ")}. Save those first. Until then, these stay on this device.</p>}
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" className={primaryButton} onClick={move} data-testid="move-work-btn">Move it into my account</button>
            <button type="button" className={`${secondaryButton} !border-red-500/50 !text-red-300`} onClick={async () => { if (await eraseDevice(["device"])) setDevice(readDevice()); }}>Erase it from this device</button>
          </div>
        </>
      )}
    </Section>
  );
};

const AccountPage = () => {
  const { user, loading, authError, checkAuth, forgetUser, logout } = useAuth();
  const navigate = useNavigate();
  const [pending, setPending] = useState(() => pendingRecovery.get());
  const [checking, setChecking] = useState(false);
  const [restored, setRestored] = useState(0);
  const picker = useRef(null);
  const code = user && pending?.userId === user.user_id ? pending.code : "";

  const retry = async () => {
    setChecking(true);
    await checkAuth();
    setChecking(false);
  };

  const download = async () => {
    try {
      saveJson("foodtruck-apollo-my-data.json", await apiClient.exportAccount());
    } catch (error) {
      toast.error("Download failed", { description: error.message });
    }
  };

  // A copy goes onto this device first, then moves into the account like any other work, so
  // anything the account already has is asked about and never written over.
  const restore = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      if (readDevice().hasWork) throw new Error("Move or erase the work still on this device first.");
      const contents = await readCopy(file);
      const question = restoreQuestion(contents, false);
      if (question && !await ask(question)) return;
      const { skipped } = deviceStore.restore(contents);
      setRestored((count) => count + 1);
      window.scrollTo(0, 0);
      if (skipped) toast(`Items that could not be read: ${skipped}`);
    } catch (error) {
      toast.error("Not restored", { description: error.message });
    }
  };

  if (loading) return <PageShell title="Account" path="/account"><p role="status">Loading…</p></PageShell>;
  if (authError) {
    return (
      <PageShell title="Account" path="/account">
        <section className={cardClass} role="alert">
          <h2 className="font-heading text-xl font-bold text-white">We could not reach the server</h2>
          <p className="mt-1 text-zinc-300">You are not signed out. Check your connection, then try again.</p>
          <button type="button" className={`${primaryButton} mt-4`} onClick={retry} disabled={checking}>{checking ? "Trying…" : "Try again"}</button>
        </section>
      </PageShell>
    );
  }
  if (!user) return <PageShell title="Account" path="/account"><SignedOut /></PageShell>;

  return (
    <PageShell title="Account" intro={`Signed in as ${user.email}`} path="/account">
      <LeftOnDevice key={restored} startMoving={restored > 0} />
      <Section
        title="Recovery code"
        text={user.has_recovery_code
          ? "You have one. If you lost it, make a new one and the old one stops working."
          : "You do not have one yet. Without it, a forgotten password cannot be reset."}
      >
        {code
          ? <div className="mt-4"><RecoveryCode code={code} replaced={pending.wasReset && "This is your new code."} onDone={() => { pendingRecovery.clear(); setPending(null); checkAuth(); }} /></div>
          : (
            <PasswordForm
              action="Make a new code"
              onSubmit={async (password) => {
                const entry = { code: (await apiClient.createRecoveryCode(password)).recovery_code, userId: user.user_id, next: "/account", screen: "/account", wasReset: user.has_recovery_code };
                pendingRecovery.set(entry);
                setPending(entry);
              }}
            />
          )}
      </Section>
      <Section title="Change password" text="This also signs out your other phones and computers.">
        <PasswordForm action="Change password" newPassword onSubmit={async (password, next) => toast.success((await apiClient.changePassword(password, next)).message)} />
      </Section>
      <Section title="Sign out everywhere else" text="Use this if you lost a phone or signed in on someone else's computer.">
        <PasswordForm action="Sign out other devices" onSubmit={async (password) => toast.success((await apiClient.signOutEverywhere(password)).message)} />
      </Section>
      <Section title="Sign out" text="Your work stays in your account.">
        <button type="button" className={`${secondaryButton} mt-4`} onClick={logout} data-testid="account-sign-out">Sign out</button>
      </Section>
      <Section title="Download my data" text="A backup of everything saved in your account. It is a file for restoring your work, not for reading.">
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" className={secondaryButton} onClick={download} data-testid="export-data-btn">Download</button>
          <button type="button" className={secondaryButton} onClick={() => picker.current.click()} data-testid="account-restore-btn">Restore from a copy</button>
          <input ref={picker} type="file" accept="application/json,.json" className="hidden" onChange={restore} aria-label="Choose a copy to restore" data-testid="account-restore-input" />
        </div>
      </Section>
      <Section title="Delete my account" text="This erases your trucks, recipes, plans and files, and ends any paid plan right away. It cannot be undone.">
        <PasswordForm
          action="Delete my account" danger
          confirm={{ title: "Delete your account?", text: "Everything in it goes away: trucks, recipes, plans and files. This cannot be undone.", yes: "Delete everything", no: "Keep it" }}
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
