import React, { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import { Compass, Plus, Lightbulb, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import SEO from "@/components/SEO";
import { useAuth } from "@/contexts/AuthContext";
import { apiClient } from "@/lib/api";
import { CATEGORIES, COMMON_REQUIREMENTS, STATUSES, localDate, summarizePermits } from "@/lib/permits.mjs";

const emptyForm = { name: "", category: "health", status: "pending", due_date: "", notes: "" };
const fieldClass = "w-full bg-black/40 border border-border-col rounded-lg px-3 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-primary";
const labelClass = "block text-xs font-bold text-slate-400 mb-1";
const categoryNames = Object.fromEntries(CATEGORIES);

const PaperTrailPermits = () => {
  const { loading: checkingSession, user } = useAuth();
  const [permits, setPermits] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState("");
  const [filter, setFilter] = useState("all");

  const loadPermits = useCallback(async () => {
    setIsLoading(true);
    try {
      setPermits(await apiClient.getPermits());
      setLoadError("");
    } catch (error) {
      setLoadError(error.message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (checkingSession) return;
    if (user) loadPermits();
    else {
      setPermits([]);
      setIsLoading(false);
    }
  }, [checkingSession, user, loadPermits]);

  const run = async (key, action, failure) => {
    setBusy(key);
    try {
      await action();
      return true;
    } catch (error) {
      toast.error(failure, { description: error.message });
      return false;
    } finally {
      setBusy("");
    }
  };

  const addPermit = (permit) => run(`add-${permit.name}`, async () => {
    const saved = await apiClient.savePermit({ ...permit, due_date: permit.due_date || null });
    setPermits((current) => [saved, ...current]);
    toast.success("Added to your list", { description: "This is your own record. Nothing was sent to any office." });
  }, "Failed to add");

  const handleSubmit = async (event) => {
    event.preventDefault();
    const name = form.name.trim();
    if (!name) return;
    if (await addPermit({ ...form, name })) setForm(emptyForm);
  };

  const changeStatus = (permit, status) => run(permit.id, async () => {
    await apiClient.updatePermitStatus(permit.id, status);
    setPermits((current) => current.map((item) => item.id === permit.id ? { ...item, status } : item));
  }, "Failed to update");

  const removePermit = (permit) => run(permit.id, async () => {
    await apiClient.deletePermit(permit.id);
    setPermits((current) => current.filter((item) => item.id !== permit.id));
    toast.success(`${permit.name} removed`);
  }, "Failed to remove");

  const today = localDate();
  const summary = summarizePermits(permits, today);
  const shown = permits.filter((permit) => filter === "all" || (permit.status === "complete") === (filter === "approved"));
  const listed = new Set(permits.map((permit) => permit.name.toLowerCase()));
  const suggestions = COMMON_REQUIREMENTS.filter((item) => !listed.has(item.name.toLowerCase()));

  return (
    <div className="bg-transparent font-display text-slate-100 min-h-screen">
      <SEO 
        title="Paper Trail - Permits Navigator"
        description="Keep your own list of food truck permits, inspections, statuses and due dates in one place."
        url="/paper-trail"
      />
      <header className="px-4 md:px-8 py-4 smoke-bar border-b border-white/10">
        <nav className="flex items-center gap-6 md:gap-8 text-sm">
          <Link to="/dashboard" className="text-slate-400 hover:text-slate-200">Dashboard</Link>
          <span className="text-primary font-bold border-b-2 border-primary pb-1">Permits</span>
        </nav>
      </header>

      <main className="max-w-[1200px] mx-auto p-4 md:p-8">
        <div className="flex items-start gap-4 mb-8">
          <div className="size-12 rounded-lg bg-primary/20 flex items-center justify-center shrink-0">
            <Compass className="w-6 h-6 text-primary" />
          </div>
          <div>
            <h1 className="font-header text-3xl font-bold uppercase">Paper Trail</h1>
            <p className="text-slate-400 text-sm mt-1 max-w-2xl">
              Track the permits and inspections you need. This list is for you only: it does not apply for permits or book inspections. Rules differ by place, so confirm each one with your local office.
            </p>
          </div>
        </div>

        {isLoading && <p role="status" className="text-slate-400">Loading your permits…</p>}
        {loadError && <p role="alert" className="text-red-400">Your permits could not be loaded. {loadError}</p>}
        {!isLoading && !user && (
          <p data-testid="permits-signed-out"><Link to="/login" className="text-primary underline">Sign in</Link> to keep your permit list.</p>
        )}

        {!isLoading && user && !loadError && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-4">
              <section className="smoke rounded-xl" data-testid="permit-list" aria-labelledby="permit-list-heading">
                <h2 id="permit-list-heading" className="font-bold uppercase tracking-wide text-sm px-6 py-4 border-b border-border-col">Your list</h2>
                {permits.length > 0 && (
                  <div className="mx-6 mt-4 grid grid-cols-3 gap-1 rounded-xl bg-black/40 p-1" role="group" aria-label="Show permits">
                    {[["all", "All"], ["open", "Still open"], ["approved", "Approved"]].map(([id, label]) => (
                      <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)} data-testid={`permit-filter-${id}`} className={`rounded-lg text-sm font-semibold ${filter === id ? "bg-white/15 text-white" : "text-slate-400 hover:text-white"}`}>{label}</button>
                    ))}
                  </div>
                )}
                {permits.length > 0 && shown.length === 0 && <p className="px-6 py-5 text-sm text-slate-400">Nothing here right now.</p>}
                {permits.length === 0 && <p className="px-6 py-5 text-sm text-slate-400">Nothing here yet. Add a permit below, or start from the common ones.</p>}
                <ul className="divide-y divide-border-col">
                  {shown.map((permit) => (
                    <li key={permit.id} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center gap-3">
                      <div className="flex-1 min-w-0">
                        <p className="font-medium break-words">{permit.name}</p>
                        <p className="text-xs text-slate-400">
                          {categoryNames[permit.category] || permit.category}
                          {permit.due_date && ` · Date: ${permit.due_date}`}
                          {permit.due_date && permit.status !== "complete" && permit.due_date < today && <span className="text-red-400 font-bold"> · Past due</span>}
                        </p>
                        {permit.notes && <p className="text-xs text-slate-400 mt-1 break-words">{permit.notes}</p>}
                      </div>
                      <div className="flex items-center gap-2">
                        <select
                          aria-label={`Status of ${permit.name}`}
                          className={fieldClass}
                          value={permit.status}
                          disabled={busy === permit.id}
                          onChange={(event) => changeStatus(permit, event.target.value)}
                        >
                          {STATUSES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                        </select>
                        <button
                          type="button"
                          aria-label={`Remove ${permit.name}`}
                          disabled={busy === permit.id}
                          onClick={() => removePermit(permit)}
                          className="p-2.5 rounded-lg border border-border-col text-slate-400 hover:text-red-400 disabled:opacity-50"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>

              <form onSubmit={handleSubmit} className="smoke rounded-xl p-6 space-y-4" data-testid="permit-form">
                <h2 className="font-bold uppercase tracking-wide text-sm">Add a permit or inspection</h2>
                <label className="block"><span className={labelClass}>Name</span>
                  <input required maxLength={120} className={fieldClass} value={form.name} data-testid="permit-name"
                    onChange={(event) => setForm({ ...form, name: event.target.value })} />
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <label><span className={labelClass}>Office</span>
                    <select className={fieldClass} value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}>
                      {CATEGORIES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                    </select>
                  </label>
                  <label><span className={labelClass}>Status</span>
                    <select className={fieldClass} value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
                      {STATUSES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                    </select>
                  </label>
                  <label><span className={labelClass}>Due or inspection date</span>
                    <input type="date" className={fieldClass} value={form.due_date} onChange={(event) => setForm({ ...form, due_date: event.target.value })} />
                  </label>
                </div>
                <label className="block"><span className={labelClass}>Notes (contact, fee, confirmation number)</span>
                  <textarea rows={2} maxLength={1000} className={fieldClass} value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} />
                </label>
                <button
                  type="submit"
                  disabled={Boolean(busy)}
                  className="py-3 px-5 bg-primary rounded-xl text-[#0D0D0D] font-bold text-sm flex items-center justify-center gap-2 hover:bg-primary/90 disabled:opacity-50" 
                  data-testid="new-permit-btn"
                >
                  {busy.startsWith("add-") ? <Loader2 className="w-5 h-5 animate-spin" /> : <Plus className="w-5 h-5" />}
                  Add to my list
                </button>
              </form>
            </div>

            <div className="space-y-4">
              <section className="smoke rounded-xl p-6" data-testid="progress-card">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">Approved</h2>
                  <p className="text-2xl font-header font-bold text-primary">{summary.approved} of {summary.total}</p>
                </div>
                <div className="w-full h-2 bg-border-col rounded-full overflow-hidden">
                  <div className="h-full bg-primary rounded-full" style={{ width: `${summary.percent}%` }}></div>
                </div>
                <dl className="mt-5 space-y-2 text-sm">
                  <div className="flex justify-between"><dt className="text-slate-400">Still open</dt><dd className="font-bold">{summary.open}</dd></div>
                  <div className="flex justify-between"><dt className="text-slate-400">Dates coming up</dt><dd className="font-bold">{summary.upcoming}</dd></div>
                  <div className="flex justify-between"><dt className="text-slate-400">Past due</dt><dd className={`font-bold ${summary.overdue ? "text-red-400" : ""}`}>{summary.overdue}</dd></div>
                </dl>
              </section>

              {suggestions.length > 0 && (
                <section className="smoke rounded-xl p-6" data-testid="common-requirements">
                  <h2 className="font-bold text-sm mb-1">Common in the US</h2>
                  <p className="text-xs text-slate-400 mb-3">Ask your local offices which of these apply to you.</p>
                  <ul className="space-y-2">
                    {suggestions.map((item) => (
                      <li key={item.name}>
                        <button
                          type="button"
                          disabled={Boolean(busy)}
                          onClick={() => addPermit({ ...emptyForm, ...item })}
                          className="w-full text-left text-sm flex items-start gap-2 p-2 rounded-lg border border-border-col hover:border-primary/40 disabled:opacity-50"
                        >
                          <Plus className="w-4 h-4 text-primary shrink-0 mt-0.5" aria-hidden="true" /> {item.name}
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <section className="smoke rounded-xl p-5 flex items-start gap-3">
                <Lightbulb className="w-5 h-5 text-primary shrink-0" />
                <p className="text-sm text-slate-400 leading-relaxed">
                  Many health departments ask for proof of a licensed commercial kitchen (commissary) for prep and waste disposal. Ask about it early.
                </p>
              </section>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default PaperTrailPermits;
