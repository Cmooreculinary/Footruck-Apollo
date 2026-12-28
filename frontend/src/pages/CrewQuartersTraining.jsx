import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { CircleCheck, Download, Eye, Loader2, Pencil, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import PageShell, { cardClass, fieldClass, primaryButton, secondaryButton } from "@/components/PageShell";
import Dialog from "@/components/Dialog";
import { useAuth } from "@/contexts/AuthContext";
import { apiClient } from "@/lib/api";
import { signInPath } from "@/lib/nextPath.mjs";
import { TRAINING_TOPICS } from "@/lib/launchChecklist.mjs";
import { shrinkPhoto } from "@/lib/shrinkPhoto";
import { ACCEPT, LIMITS, MAX_DOCUMENTS, MAX_UPLOAD_BYTES, fileProblem, fileToDataUrl, keepExtension } from "@/lib/files.mjs";

const CATEGORIES = [["safety", "Food safety"], ["service", "Customer service"], ["emergency", "Emergency"], ["general", "Other"]];
const categoryNames = Object.fromEntries(CATEGORIES);
const PICTURES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
const iconButton = "inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 px-3 text-sm text-zinc-200 hover:bg-white/5 disabled:opacity-50";

const formatBytes = (bytes) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
};

const download = (doc) => {
  const link = document.createElement("a");
  link.href = doc.data_url;
  link.download = doc.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
};

const CrewQuartersTraining = () => {
  const { user, loading, service, authError } = useAuth();
  const userId = user?.user_id;
  const [done, setDone] = useState(null); // ids of the topics marked, once loaded
  const [ticksError, setTicksError] = useState("");
  const [savingTopic, setSavingTopic] = useState(null);
  const [documents, setDocuments] = useState(null);
  const [filesError, setFilesError] = useState("");
  const [filter, setFilter] = useState("all");
  const [details, setDetails] = useState(null); // { file } or { doc }, plus name, category, error
  const [preview, setPreview] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState("");
  const [attempt, setAttempt] = useState(0);
  const picker = useRef(null);

  useEffect(() => {
    if (loading) return undefined;
    let current = true;
    setTicksError("");
    setFilesError("");
    setDone(null);
    setDocuments(null);
    apiClient.getTrainingProgress()
      .then((saved) => { if (current) setDone(saved.filter((item) => item.completed).map((item) => item.module_id)); })
      .catch((error) => { if (current) setTicksError(error.message); });
    if (userId) {
      apiClient.listTrainingDocuments()
        .then((saved) => { if (current) setDocuments(saved); })
        .catch((error) => { if (current) setFilesError(error.message); });
    }
    return () => { current = false; };
  }, [loading, userId, attempt]);

  const run = async (key, action, failure) => {
    setBusy(key);
    try {
      await action();
    } catch (error) {
      toast.error(failure, { description: error.message });
    } finally {
      setBusy("");
    }
  };

  const mark = async (topic, completed) => {
    setSavingTopic(topic.id);
    try {
      await apiClient.saveTrainingProgress({ module_id: topic.id, module_title: topic.title, completed });
      setDone((ids) => (completed ? [...ids, topic.id] : ids.filter((id) => id !== topic.id)));
    } catch (error) {
      toast.error("Not saved", { description: error.message });
    } finally {
      setSavingTopic(null);
    }
  };

  const picked = async (event) => {
    const chosen = event.target.files?.[0];
    event.target.value = ""; // the same file can be picked again
    if (!chosen) return;
    setBusy("photo");
    const file = await shrinkPhoto(chosen, MAX_UPLOAD_BYTES);
    setBusy("");
    const problem = fileProblem(file);
    if (problem) toast.error("Not added", { description: problem });
    else setDetails({ file, name: file.name, category: filter === "all" ? "general" : filter });
  };

  const saveDetails = async (event) => {
    event.preventDefault();
    const { file, doc, category } = details;
    const name = keepExtension(details.name, (file || doc).name).slice(0, 200);
    if (!name) return;
    setBusy("details");
    try {
      if (file) {
        const created = await apiClient.uploadTrainingDocument({
          name, category, file_type: file.type || "application/octet-stream", size: file.size, data_url: await fileToDataUrl(file),
        });
        setDocuments((list) => [created, ...list]);
        setFilter("all");
      } else {
        const saved = await apiClient.updateTrainingDocument(doc.id, { name, category });
        setDocuments((list) => list.map((item) => (item.id === doc.id ? { ...item, ...saved } : item)));
      }
      setDetails(null);
      toast.success(file ? "Document added" : "Saved");
    } catch (error) {
      setDetails((now) => now && { ...now, error: error.message });
    } finally {
      setBusy("");
    }
  };

  // Files are large, so each one is fetched only when it is opened.
  const withFile = (doc, action) => run(doc.id, async () => action(await apiClient.getTrainingDocument(doc.id)), "That file did not open");

  const remove = () => {
    const doc = deleting;
    setDeleting(null);
    run(doc.id, async () => {
      await apiClient.deleteTrainingDocument(doc.id);
      setDocuments((list) => list.filter((item) => item.id !== doc.id));
      toast.success("Document deleted");
    }, "Not deleted");
  };

  const shown = (documents || []).filter((doc) => filter === "all" || doc.category === filter);
  const full = (documents?.length || 0) >= MAX_DOCUMENTS;

  return (
    <PageShell path="/crew-quarters" intro="A short reminder list for training your crew, and a place for your own documents.">
      <section className={cardClass} data-testid="training-modules">
        <h2 className="font-heading text-2xl">Reminder list</h2>
        <p className="text-sm text-zinc-300">
          {done && `${done.length} of ${TRAINING_TOPICS.length} topics done. `}Teach these yourself, then mark them. This is not a lesson or a food safety certificate.
        </p>
        {ticksError && (
          <div className="mt-3">
            <p role="alert" className="mb-2 text-red-300">Your list could not be loaded. {ticksError}</p>
            <button type="button" className={secondaryButton} onClick={() => setAttempt((count) => count + 1)}>Try again</button>
          </div>
        )}
        <ul className="mt-2 divide-y divide-white/10">
          {TRAINING_TOPICS.map((topic) => {
            const marked = done?.includes(topic.id);
            return (
              <li key={topic.id} className="py-3">
                <h3 className="font-semibold">{topic.title}</h3>
                <p className="text-sm text-zinc-400">{topic.description}</p>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  {marked
                    ? <span className="flex items-center gap-2 text-sm font-semibold text-emerald-300"><CircleCheck className="h-4 w-4" aria-hidden="true" /> Marked as trained</span>
                    : <span className="text-sm text-zinc-400">Not marked yet</span>}
                  <button
                    type="button" disabled={!done || savingTopic === topic.id} onClick={() => mark(topic, !marked)}
                    className={marked ? secondaryButton : primaryButton} data-steady data-testid={`${marked ? "untrain" : "train"}-btn-${topic.id}`}
                  >
                    {marked ? "Undo" : "Mark as trained"}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className={cardClass} data-testid="doc-vault">
        <h2 className="font-heading text-2xl">Your documents</h2>
        <p className="text-sm text-zinc-300">Keep your own cleaning schedule and your plan for fire, gas leaks and breakdowns here.</p>

        {!loading && !user && (
          <div className="mt-3" data-testid="files-signed-out">
            {authError ? (
              <p className="text-sm">{authError} Documents open again when the connection is back.</p>
            ) : (
              <>
                <p className="mb-3 text-sm">Documents need a free account. The reminder list above works without one.</p>
                {service.accounts
                  ? (
                    <div className="flex flex-wrap gap-3">
                      <Link to={signInPath("/crew-quarters", true)} className={primaryButton}>Create a free account</Link>
                      <Link to={signInPath("/crew-quarters")} className={secondaryButton}>Sign in</Link>
                    </div>
                  )
                  : <p className="text-sm text-zinc-400">Accounts are not open right now.</p>}
              </>
            )}
          </div>
        )}

        {user && (
          <>
            <p className="mt-3 text-sm text-zinc-400" data-testid="file-limits">{LIMITS}</p>
            <input ref={picker} type="file" className="hidden" accept={ACCEPT} onChange={picked} aria-label="Choose a document" data-testid="doc-file-input" />
            <button type="button" className={`${primaryButton} mt-2 w-full sm:w-auto`} disabled={!documents || full || busy === "photo"} onClick={() => picker.current.click()} data-testid="upload-doc-btn">
              <Upload className="h-4 w-4" aria-hidden="true" /> {busy === "photo" ? "Getting it ready…" : "Add a document"}
            </button>
            {full && <p className="mt-2 text-sm text-amber-200">You have {MAX_DOCUMENTS} files. Delete one to add another.</p>}
            {filesError && (
              <div className="mt-3">
                <p role="alert" className="mb-2 text-red-300">Your documents could not be loaded. {filesError}</p>
                <button type="button" className={secondaryButton} onClick={() => setAttempt((count) => count + 1)}>Try again</button>
              </div>
            )}
            {documents && documents.length === 0 && <p className="mt-4 text-sm text-zinc-400">No documents yet.</p>}
            {documents && documents.length > 0 && (
              <>
                <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Show documents">
                  {[["all", "All"], ...CATEGORIES].map(([id, label]) => (
                    <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)} data-testid={`category-${id}`} className={`rounded-full border px-4 text-sm font-semibold ${filter === id ? "border-[#EC5B13] bg-[#EC5B13] text-[#0D0D0D]" : "border-white/15 text-zinc-300"}`}>{label}</button>
                  ))}
                </div>
                {shown.length === 0 && <p className="mt-4 text-sm text-zinc-400">No files here. Tap All to see everything.</p>}
                <ul className="mt-2 divide-y divide-white/10">
                  {shown.map((doc) => (
                    <li key={doc.id} className="min-w-0 py-3" data-testid={`doc-row-${doc.id}`}>
                      <p className="break-words font-semibold [overflow-wrap:anywhere]">{doc.name}</p>
                      <p className="text-sm text-zinc-400">{categoryNames[doc.category] || "Other"} · {formatBytes(doc.size)}</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <button type="button" className={iconButton} disabled={busy === doc.id} onClick={() => withFile(doc, setPreview)} aria-label={`Open ${doc.name}`}>
                          {busy === doc.id ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />} Open
                        </button>
                        <button type="button" className={iconButton} onClick={() => setDetails({ doc, name: doc.name, category: doc.category })} aria-label={`Edit ${doc.name}`}>
                          <Pencil className="h-4 w-4" aria-hidden="true" /> Edit
                        </button>
                        <button type="button" className={iconButton} disabled={busy === doc.id} onClick={() => withFile(doc, download)} aria-label={`Download ${doc.name}`}>
                          <Download className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button type="button" className={`${iconButton} ml-auto`} onClick={() => setDeleting(doc)} aria-label={`Delete ${doc.name}`} data-testid={`doc-delete-${doc.id}`}>
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
      </section>

      <Dialog
        open={Boolean(details)} onClose={() => setDetails(null)} title={details?.file ? "Add a document" : "Edit document"}
        actions={<button type="submit" form="doc-details" className={primaryButton} disabled={busy === "details" || !details?.name.trim()} data-testid="doc-save">{busy === "details" ? "Saving…" : details?.file ? "Upload" : "Save"}</button>}
      >
        {details && (
          <form id="doc-details" onSubmit={saveDetails} className="space-y-4">
            <label className="block text-sm font-semibold text-zinc-300">Name
              <input className={`${fieldClass} mt-1 font-normal`} maxLength={200} value={details.name} onChange={(event) => setDetails({ ...details, name: event.target.value })} />
            </label>
            <label className="block text-sm font-semibold text-zinc-300">Category
              <select className={`${fieldClass} mt-1 font-normal`} value={details.category} onChange={(event) => setDetails({ ...details, category: event.target.value })}>
                {CATEGORIES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
            {details.error && <p role="alert" className="text-sm text-red-300">Not saved. {details.error}</p>}
          </form>
        )}
      </Dialog>

      <Dialog
        open={Boolean(preview)} onClose={() => setPreview(null)} title={preview?.name} className="!max-w-3xl"
        actions={<button type="button" className={primaryButton} onClick={() => download(preview)}><Download className="h-4 w-4" aria-hidden="true" /> Download</button>}
      >
        {preview && (PICTURES.includes(preview.file_type) ? (
          <img src={preview.data_url} alt={preview.name} className="mx-auto max-w-full" />
        ) : ["application/pdf", "text/plain"].includes(preview.file_type) ? (
          <>
            <iframe src={preview.data_url} title={preview.name} className="h-[55vh] w-full rounded bg-white" />
            <p className="mt-2 text-sm text-zinc-400">If it looks blank, tap Download.</p>
          </>
        ) : (
          <p>This kind of file cannot be shown here. Tap Download to open it.</p>
        ))}
      </Dialog>

      <Dialog
        open={Boolean(deleting)} onClose={() => setDeleting(null)} title="Delete this document?"
        actions={(
          <>
            <button type="button" className={secondaryButton} onClick={() => setDeleting(null)} data-autofocus>Keep it</button>
            <button type="button" className={primaryButton} onClick={remove} data-testid="confirm-delete">Delete</button>
          </>
        )}
      >
        <p className="[overflow-wrap:anywhere]">{deleting?.name} will be deleted. This cannot be undone.</p>
      </Dialog>
    </PageShell>
  );
};

export default CrewQuartersTraining;
