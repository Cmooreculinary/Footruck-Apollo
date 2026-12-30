import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import PageShell, { cardClass, fieldClass, primaryButton, secondaryButton } from "@/components/PageShell";
import Dialog from "@/components/Dialog";
import NextStep from "@/components/NextStep";
import SaveStatus from "@/components/SaveStatus";
import { useAuth } from "@/contexts/AuthContext";
import useDraft from "@/hooks/useDraft";
import useOnReturn from "@/hooks/useOnReturn";
import { apiClient } from "@/lib/api";
import { drafts } from "@/lib/drafts.mjs";
import { notSavedToast } from "@/lib/savedToast";
import { undoToast } from "@/lib/undoToast";
import { CATEGORIES, COMMON_REQUIREMENTS, DUE_LABELS, STATUSES, dateProblem, dueState, formatDate, localDate, sortPermits, summarizePermits } from "@/lib/permits.mjs";

const emptyForm = { name: "", category: "health", status: "pending", due_date: "", notes: "" };
const categoryNames = Object.fromEntries(CATEGORIES);
const labelClass = "mb-1 block text-sm font-semibold text-zinc-300";
const helpFor = (name) => COMMON_REQUIREMENTS.find((item) => item.name === name)?.help;
const fieldsOf = (permit) => ({
  name: permit.name, category: permit.category, status: permit.status, due_date: permit.due_date || "", notes: permit.notes || "",
});
const toRecord = (form) => ({ ...form, name: form.name.trim(), due_date: form.due_date || null });

const PermitFields = ({ form, setForm, error, focusDate = false }) => {
  const field = (key) => ({ className: fieldClass, value: form[key], onChange: (event) => setForm({ ...form, [key]: event.target.value }) });
  return (
    <>
      <label className="block"><span className={labelClass}>Name</span>
        <input required maxLength={120} {...field("name")} data-testid="permit-name" />
      </label>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <label className="min-w-0"><span className={labelClass}>Due or inspection date</span>
          <input type="date" {...field("due_date")} data-autofocus={focusDate || undefined} aria-invalid={Boolean(error)} data-testid="permit-date" />
          {error && <span role="alert" className="mt-1 block text-sm text-red-300">{error}</span>}
        </label>
        <label className="min-w-0"><span className={labelClass}>Status</span>
          <select {...field("status")}>{STATUSES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>
        </label>
        <label className="min-w-0"><span className={labelClass}>Who handles it</span>
          <select {...field("category")}>{CATEGORIES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>
        </label>
      </div>
      <label className="block"><span className={labelClass}>Notes (who to call, fee, confirmation number)</span>
        <textarea rows={3} maxLength={1000} {...field("notes")} />
      </label>
    </>
  );
};

/** The pop-up for one entry. What is typed is kept until it is saved. */
const EditPermit = ({ permit, focusDate, onClose, onSave }) => {
  // Only what was typed is kept, so a status changed on the list is not undone by an older draft.
  const saved = fieldsOf(permit);
  const draft = useDraft(`permit:${permit.id}`, {});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const form = { ...saved, ...draft.value };
  const setForm = (next) => draft.setValue(Object.fromEntries(Object.entries(next).filter(([key, value]) => value !== saved[key])));

  const submit = async (event) => {
    event.preventDefault();
    if (!form.name.trim()) return;
    const problem = form.due_date === (permit.due_date || "") ? "" : dateProblem(form.due_date);
    setError(problem);
    if (problem) return;
    setBusy(true);
    await onSave(toRecord(form), draft.saving(), setError);
    setBusy(false);
  };

  return (
    <Dialog
      open onClose={onClose} title={permit.name}
      actions={<button type="submit" form="edit-permit" className={primaryButton} disabled={busy || !draft.ready} data-testid="save-permit">{busy ? "Saving…" : "Save"}</button>}
    >
      {helpFor(permit.name) && <p className="mb-4 text-sm text-zinc-300">{helpFor(permit.name)}</p>}
      <form id="edit-permit" onSubmit={submit} className="space-y-4" noValidate>
        <SaveStatus work={draft} />
        {/* The pop-up closes once it is saved, so nothing may be typed into it meanwhile. */}
        <fieldset disabled={busy} className="min-w-0 space-y-4 disabled:opacity-60">
          <PermitFields form={form} setForm={setForm} error={error} focusDate={focusDate} />
        </fieldset>
      </form>
    </Dialog>
  );
};

const PaperTrailPermits = () => {
  const { loading, user, draftOwner } = useAuth();
  const userId = user?.user_id;
  const [permits, setPermits] = useState([]);
  const [status, setStatus] = useState("loading");
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState("");
  const [adding, setAdding] = useState(false); // the form's own permit is on its way
  const [filter, setFilter] = useState("all");
  const [editing, setEditing] = useState(null); // { id, focusDate }
  const [duplicate, setDuplicate] = useState(null); // { name, go }
  const [shownId, setShownId] = useState(null);
  const [dateError, setDateError] = useState("");
  const [savedId, setSavedId] = useState(null); // the entry whose status was just saved
  const navigate = useNavigate();
  const draft = useDraft("permit:new", emptyForm);
  const rows = useRef({});

  const load = useCallback(async () => {
    setStatus("loading");
    try {
      setPermits(await apiClient.getPermits());
      setStatus("ready");
    } catch (error) {
      setLoadError(error.message);
      setStatus("failed");
    }
  }, []);

  useEffect(() => {
    if (!loading) load();
  }, [loading, userId, draftOwner, load]);

  // Back from another phone, tab or app: show what was changed there.
  useOnReturn(() => {
    if (status === "ready" && !busy) apiClient.getPermits().then(setPermits).catch(() => {});
  });

  // Bring the entry just added or changed into view, once any pop-up has closed.
  useEffect(() => {
    if (!shownId || editing) return undefined;
    const timer = setTimeout(() => rows.current[shownId]?.scrollIntoView({ block: "center" }), 80);
    return () => clearTimeout(timer);
  }, [shownId, editing, permits]);

  const run = async (key, action, failure) => {
    setBusy(key);
    try {
      await action();
      return true;
    } catch (error) {
      notSavedToast(error, { title: failure, path: "/paper-trail", navigate });
      return false;
    } finally {
      setBusy("");
    }
  };

  const nameTaken = (name, exceptId) => permits.some((item) => item.id !== exceptId && item.name.trim().toLowerCase() === name.trim().toLowerCase());
  const askIfTaken = (name, exceptId, go) => (nameTaken(name, exceptId) ? setDuplicate({ name, go }) : go());

  const add = (record, { open = false, after } = {}) => run(`add-${record.name}`, async () => {
    const saved = await apiClient.savePermit(record);
    setPermits((current) => [saved, ...current]);
    setFilter("all");
    setShownId(saved.id);
    after?.();
    if (open) setEditing({ id: saved.id, focusDate: true });
    else toast.success("Added to your list", { description: "This is your own record. Nothing was sent to any office." });
  }, "Not added");

  const submitNew = (event) => {
    event.preventDefault();
    const form = draft.value;
    if (!form.name.trim()) return;
    const problem = dateProblem(form.due_date);
    setDateError(problem);
    if (problem) return;
    const worked = draft.saving();
    askIfTaken(form.name, null, async () => {
      setAdding(true);
      await add(toRecord(form), { after: worked });
      setAdding(false);
    });
  };

  const update = (id, changes) => apiClient.updatePermit(id, changes).then((saved) => {
    setPermits((current) => current.map((item) => (item.id === id ? { ...item, ...changes, ...saved } : item)));
  });

  const saveEdit = async (permit, changes, worked, setError) => {
    const go = async () => {
      try {
        await update(permit.id, changes);
        worked();
        setEditing(null);
        setShownId(permit.id);
        toast.success("Saved");
      } catch (error) {
        setError("");
        notSavedToast(error, { kept: true, path: "/paper-trail", navigate });
      }
    };
    if (changes.name.toLowerCase() !== permit.name.trim().toLowerCase() && nameTaken(changes.name, permit.id)) {
      setEditing(null); // the typed changes stay in the draft
      setDuplicate({ name: changes.name, go });
    } else await go();
  };

  const restore = (record) => apiClient.savePermit(record)
    .then((saved) => {
      setPermits((current) => [saved, ...current]);
      setShownId(saved.id);
    })
    .catch((error) => toast.error(`${record.name} was not put back`, {
      description: error.message, duration: 12000, action: { label: "Try again", onClick: () => restore(record) },
    }));

  const remove = (permit) => run(permit.id, async () => {
    await apiClient.deletePermit(permit.id);
    drafts.remove(draftOwner, `permit:${permit.id}`);
    setPermits((current) => current.filter((item) => item.id !== permit.id));
    undoToast(`Removed ${permit.name}`, () => restore(toRecord(fieldsOf(permit))));
  }, "Not removed");

  const today = localDate();
  const summary = summarizePermits(permits, today);
  const sorted = sortPermits(permits);
  const shown = sorted.filter((permit) => filter === "all" || (permit.status === "complete") === (filter === "approved"));
  const next = sorted.find((permit) => permit.status !== "complete" && permit.due_date >= today);
  const listed = new Set(permits.map((permit) => permit.name.toLowerCase()));
  const suggestions = COMMON_REQUIREMENTS.filter((item) => !listed.has(item.name.toLowerCase()));
  const editingPermit = editing && permits.find((permit) => permit.id === editing.id);

  return (
    <PageShell
      path="/paper-trail" wide
      intro="Your own list of permits and inspections. It does not apply or book for you. Rules differ by place, so check with your local office."
    >
      {status === "loading" && <p role="status" className="text-zinc-400">Loading your permits…</p>}
      {status === "failed" && (
        <div className={cardClass}>
          <p role="alert" className="mb-3 text-red-300">Your permits could not be loaded. {loadError}</p>
          <button type="button" className={secondaryButton} onClick={load}>Try again</button>
        </div>
      )}

      {status === "ready" && (
        <>
          {permits.length > 0 && (
            <section className={cardClass} data-testid="progress-card">
              <h2 className="font-heading text-3xl">{summary.approved} of {summary.total} approved</h2>
              {summary.overdue > 0 && <p className="font-bold text-red-300">{summary.overdue} past due</p>}
              <p className="break-words text-sm text-zinc-300">
                {next ? `Coming up: ${next.name}, ${formatDate(next.due_date)}` : summary.open ? "No coming dates. Tap an entry to add one." : "Everything on your list is approved. Most permits run out after a while, and we do not remind you. Write down each renewal date."}
              </p>
              <NextStep className="text-sm" />
            </section>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="min-w-0 space-y-6 lg:col-span-2">
              <section className={cardClass} data-testid="permit-list" aria-labelledby="permit-list-heading">
                <h2 id="permit-list-heading" className="font-heading text-2xl">Your list</h2>
                {permits.length === 0 && <p className="mt-2 text-sm text-zinc-300">Nothing here yet. Add your own below, or start from the common ones.</p>}
                {permits.length > 0 && (
                  <div className="mt-3 grid grid-cols-3 gap-1 rounded-xl bg-black/40 p-1" role="group" aria-label="Show permits">
                    {[["all", "All"], ["open", "Still open"], ["approved", "Approved"]].map(([id, label]) => (
                      <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)} data-testid={`permit-filter-${id}`} className={`rounded-lg text-sm font-semibold ${filter === id ? "bg-white/15 text-white" : "text-zinc-400 hover:text-white"}`}>{label}</button>
                    ))}
                  </div>
                )}
                {permits.length > 0 && shown.length === 0 && <p className="mt-4 text-sm text-zinc-300">Nothing here right now.</p>}
                <ul className="mt-2 divide-y divide-white/10">
                  {shown.map((permit) => {
                    const due = dueState(permit, today);
                    return (
                      <li key={permit.id} ref={(node) => { rows.current[permit.id] = node; }} className={`py-3 ${shownId === permit.id ? "rounded-lg bg-white/5" : ""}`} data-testid="permit-row">
                        <div className="flex items-start gap-2">
                          <button type="button" onClick={() => setEditing({ id: permit.id })} className="min-w-0 flex-1 rounded-lg px-1 text-left hover:bg-white/5">
                            {due && (
                              <span className={`mb-1 inline-block rounded px-2 py-0.5 text-xs font-bold ${due === "past" ? "bg-red-500/20 text-red-200" : "bg-amber-500/20 text-amber-200"}`}>{DUE_LABELS[due]}</span>
                            )}
                            <span className="block break-words font-semibold">{permit.name}</span>
                            <span className="block text-sm text-zinc-300">
                              {permit.due_date ? formatDate(permit.due_date) : "No date"} · {categoryNames[permit.category] || permit.category}
                            </span>
                            {permit.notes && <span className="block break-words text-sm text-zinc-400">{permit.notes}</span>}
                            <span className="text-sm text-[#F4793B] underline">Edit</span>
                          </button>
                          <button type="button" aria-label={`Remove ${permit.name}`} disabled={busy === permit.id} onClick={() => remove(permit)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-white/15 text-zinc-300 hover:text-red-300 disabled:opacity-50">
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                        <div className="mt-2 flex items-center gap-3">
                          <select
                            aria-label={`Status of ${permit.name}`} className={`${fieldClass} sm:max-w-[16rem]`} value={permit.status} aria-busy={busy === permit.id}
                            onChange={async (event) => {
                              setSavedId(null);
                              if (await run(permit.id, () => update(permit.id, { status: event.target.value }), "Not saved")) setSavedId(permit.id);
                            }}
                          >
                            {STATUSES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                          </select>
                          {savedId === permit.id && <span role="status" className="shrink-0 text-sm font-semibold text-emerald-300" data-testid="saved-mark">Saved</span>}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>

              {draft.ready && (
                <form onSubmit={submitNew} className={`${cardClass} space-y-4`} data-testid="permit-form" noValidate>
                  <h2 className="font-heading text-2xl">Add a permit or inspection</h2>
                  <SaveStatus work={draft} />
                  {/* Its boxes are emptied once it is added, so nothing may be typed into them meanwhile. */}
                  <fieldset disabled={adding} className="min-w-0 space-y-4 disabled:opacity-60">
                    <PermitFields form={draft.value} setForm={draft.setValue} error={dateError} />
                  </fieldset>
                  <button type="submit" disabled={Boolean(busy) || !draft.value.name.trim()} className={primaryButton} data-testid="new-permit-btn">
                    <Plus className="h-5 w-5" aria-hidden="true" /> Add to my list
                  </button>
                </form>
              )}
            </div>

            <div className="min-w-0 space-y-6">
              {suggestions.length > 0 && (
                <section className={cardClass} data-testid="common-requirements">
                  <h2 className="font-heading text-2xl">Common in the US</h2>
                  <p className="mb-3 text-sm text-zinc-400">Tap one to add it and give it a date. Ask your local offices which apply to you.</p>
                  <ul className="space-y-2">
                    {suggestions.map((item) => (
                      <li key={item.name}>
                        <button
                          type="button" disabled={Boolean(busy)}
                          onClick={() => add({ ...toRecord(emptyForm), name: item.name, category: item.category }, { open: true })}
                          className="flex w-full items-start gap-2 rounded-lg border border-white/15 p-3 text-left hover:border-[#EC5B13]/60 disabled:opacity-50"
                        >
                          <Plus className="mt-0.5 h-4 w-4 shrink-0 text-[#F4793B]" aria-hidden="true" />
                          <span className="min-w-0">
                            <span className="block text-sm font-semibold">{item.name}</span>
                            <span className="block text-sm text-zinc-400">{item.help}</span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              <p className="text-sm text-zinc-400">Many health departments ask for proof of a licensed commercial kitchen (commissary) for prep and waste disposal. Ask about it early.</p>
            </div>
          </div>
        </>
      )}

      {editingPermit && (
        <EditPermit
          key={editingPermit.id} permit={editingPermit} focusDate={editing.focusDate} onClose={() => setEditing(null)}
          onSave={(changes, worked, setError) => saveEdit(editingPermit, changes, worked, setError)}
        />
      )}
      <Dialog
        open={Boolean(duplicate)} onClose={() => setDuplicate(null)} title="Already on your list"
        actions={(
          <>
            <button type="button" className={secondaryButton} onClick={() => setDuplicate(null)} data-autofocus>Cancel</button>
            <button type="button" className={primaryButton} onClick={() => { const { go } = duplicate; setDuplicate(null); go(); }}>Use the name twice</button>
          </>
        )}
      >
        <p>You already have "{duplicate?.name}".</p>
      </Dialog>
    </PageShell>
  );
};

export default PaperTrailPermits;
