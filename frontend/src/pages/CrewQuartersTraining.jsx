import React, { useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { Truck, Box, Thermometer, Users, AlertTriangle, Upload, CheckCircle, Loader2, FileText, Trash2, Download, X } from "lucide-react";
import { toast } from "sonner";
import SEO from "@/components/SEO";
import SupportLink from "@/components/SupportLink";
import { useAuth } from "@/contexts/AuthContext";
import { apiClient } from "@/lib/api";
import { fileToDataUrl } from "@/lib/files.mjs";

// Topics to train on. The lessons themselves are not written yet, so nothing here claims a video or a course.
const trainingModules = [
  { id: 1, title: "Cold storage temperature checks", description: "Show each crew member how, when and where to check and log cold storage temperatures." },
  { id: 2, title: "Cleaning and sanitizing", description: "Show each crew member your cleaning schedule and how to mix sanitizer from the product label." },
  { id: 3, title: "Greeting customers", description: "Agree on how the window greets people and takes an order." },
  { id: 4, title: "Unhappy customers", description: "Agree on who decides about remakes and refunds." },
];

const CrewQuartersTraining = () => {
  const { user } = useAuth();
  const [activeCategory, setActiveCategory] = useState("all");
  const [trainingModulesState, setTrainingModulesState] = useState(trainingModules);
  const [savingModuleId, setSavingModuleId] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [isUploading, setIsUploading] = useState(false);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [openingId, setOpeningId] = useState(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (!user) return undefined;
    let current = true;
    const failed = (title) => (error) => { if (current) toast.error(title, { description: error.message }); };
    apiClient.listTrainingDocuments()
      .then((saved) => { if (current) setDocuments(saved); })
      .catch(failed("Your documents were not loaded"));
    apiClient.getTrainingProgress()
      .then((saved) => {
        if (!current) return;
        const done = new Set(saved.filter((item) => item.completed).map((item) => item.module_id));
        setTrainingModulesState((modules) => modules.map((item) => ({ ...item, completed: done.has(item.id) })));
      })
      .catch(failed("Your training checklist was not loaded"));
    return () => { current = false; };
  }, [user]);

  const setTrained = async (module, completed) => {
    setSavingModuleId(module.id);
    try {
      await apiClient.saveTrainingProgress({ module_id: module.id, module_title: module.title, completed });
      setTrainingModulesState((modules) => modules.map((item) => (item.id === module.id ? { ...item, completed } : item)));
      toast.success(completed ? "Marked as trained" : "Mark removed", { description: module.title });
    } catch (error) {
      toast.error("Failed to save", { description: error.message });
    } finally {
      setSavingModuleId(null);
    }
  };

  const handleUploadDoc = () => {
    fileInputRef.current?.click();
  };

  const onFileSelected = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // reset for re-upload
    if (!file) return;
    setIsUploading(true);
    try {
      const dataUrl = await fileToDataUrl(file);
      const created = await apiClient.uploadTrainingDocument({
        name: file.name,
        category: activeCategory === "all" ? "general" : activeCategory,
        file_type: file.type || "application/octet-stream",
        size: file.size,
        data_url: dataUrl,
      });
      setDocuments((prev) => [created, ...prev]);
      toast.success("Document uploaded", { description: `${file.name} added to your vault.` });
    } catch (err) {
      toast.error("Upload failed", { description: err.message || "Please try again." });
    } finally {
      setIsUploading(false);
    }
  };

  const handleDeleteDoc = async ({ id: docId, name }) => {
    if (!window.confirm(`Delete ${name}? This cannot be undone.`)) return;
    try {
      await apiClient.deleteTrainingDocument(docId);
      setDocuments((prev) => prev.filter((d) => d.id !== docId));
      toast.success("Document removed");
    } catch (err) {
      toast.error("Failed to delete", { description: err.message });
    }
  };

  // Files are large, so each one is fetched only when it is opened.
  const withFile = async (doc, action) => {
    setOpeningId(doc.id);
    try {
      action(await apiClient.getTrainingDocument(doc.id));
    } catch (error) {
      toast.error("That file did not open", { description: error.message });
    } finally {
      setOpeningId(null);
    }
  };

  const handleDownloadDoc = (doc) => {
    const a = document.createElement("a");
    a.href = doc.data_url;
    a.download = doc.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const shownDocuments = documents.filter((doc) => activeCategory === "all" || doc.category === activeCategory);

  const formatBytes = (bytes) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  };

  return (
    <div className="relative flex h-auto min-h-screen w-full flex-col overflow-x-hidden bg-transparent font-lexend text-slate-100">
      <SEO 
        title="Crew Quarters - Training Bible"
        description="Keep track of crew training for your food truck. Training checklist and a private place for your crew documents."
        url="/crew-quarters"
      />
      {/* Header */}
      <header className="flex items-center justify-between smoke-bar border-b border-white/10 px-4 lg:px-10 py-4 sticky top-0 z-50">
        <div className="flex flex-wrap items-center gap-x-8 gap-y-2">
          <div className="flex items-center gap-3 text-primary">
            <Truck className="w-7 h-7" />
            <h2 className="text-slate-100 text-xl font-bold leading-tight tracking-tight uppercase">Crew Quarters</h2>
          </div>
          <nav className="flex items-center gap-8">
            <Link to="/dashboard" className="text-slate-400 hover:text-primary text-sm font-medium transition-colors">Dashboard</Link>
            <span className="text-primary text-sm font-bold border-b-2 border-primary pb-1">Training</span>
          </nav>
        </div>
      </header>

      {/* Main */}
      <main className="flex flex-1 flex-col px-4 lg:px-10 py-8 max-w-7xl mx-auto w-full">
        {/* Title */}
        <div className="mb-10 flex flex-col gap-2">
          <div className="flex items-center gap-2 text-primary text-sm font-bold tracking-widest uppercase">
            <span className="text-sm">⚙️</span>
            Phase 6: Crew Quarters
          </div>
          <h1 className="text-slate-100 text-5xl font-black leading-tight tracking-tighter">Training & Operations Bible</h1>
          <p className="text-slate-400 text-lg max-w-2xl font-light">
            A training checklist and a private place to keep your crew documents.
          </p>
        </div>

        {/* Content Grid */}
        <div className="grid lg:grid-cols-12 gap-8">
          {/* Left Sidebar */}
          <aside className="lg:col-span-3 flex flex-col gap-6">
            {/* Categories */}
            <div className="smoke rounded-xl p-6">
              <h3 className="text-slate-100 text-xs font-bold uppercase tracking-widest mb-4 border-b border-steel/30 pb-2">Document Categories</h3>
              <nav className="flex flex-col gap-2">
                <button 
                  onClick={() => setActiveCategory("all")}
                  className={`flex items-center gap-3 w-full px-4 py-3 rounded-lg font-semibold transition-colors ${activeCategory === "all" ? "bg-primary text-[#0D0D0D]" : "hover:bg-steel/20 text-slate-400"}`}
                  data-testid="category-all"
                >
                  <Box className="w-5 h-5" />
                  <span>All Materials</span>
                </button>
                <button 
                  onClick={() => setActiveCategory("safety")}
                  className={`flex items-center gap-3 w-full px-4 py-3 rounded-lg transition-colors ${activeCategory === "safety" ? "bg-primary text-[#0D0D0D]" : "hover:bg-steel/20 text-slate-400"}`}
                  data-testid="category-safety"
                >
                  <Thermometer className="w-5 h-5" />
                  <span>Food Safety</span>
                </button>
                <button 
                  onClick={() => setActiveCategory("service")}
                  className={`flex items-center gap-3 w-full px-4 py-3 rounded-lg transition-colors ${activeCategory === "service" ? "bg-primary text-[#0D0D0D]" : "hover:bg-steel/20 text-slate-400"}`}
                >
                  <Users className="w-5 h-5" />
                  <span>Customer Service</span>
                </button>
                <button 
                  onClick={() => setActiveCategory("emergency")}
                  className={`flex items-center gap-3 w-full px-4 py-3 rounded-lg transition-colors ${activeCategory === "emergency" ? "bg-primary text-[#0D0D0D]" : "hover:bg-steel/20 text-slate-400"}`}
                >
                  <AlertTriangle className="w-5 h-5" />
                  <span>Emergency Docs</span>
                </button>
              </nav>
            </div>

            {/* Documentation Vault */}
            <div className="smoke rounded-xl p-6">
              <h3 className="text-slate-100 text-xs font-bold uppercase tracking-widest mb-4 border-b border-steel/30 pb-2 flex items-center justify-between">
                <span>Documentation Vault</span>
                <span className="text-[10px] text-primary normal-case tracking-normal">{shownDocuments.length} {shownDocuments.length === 1 ? "file" : "files"}</span>
              </h3>
              <div className="flex flex-col gap-3" data-testid="doc-vault">
                {/* User uploaded docs */}
                {documents.length > 0 && shownDocuments.length === 0 && (
                  <p className="text-xs text-slate-400">No files in this category. Pick All Materials to see everything.</p>
                )}
                {shownDocuments.map((doc) => (
                  <div 
                    key={doc.id} 
                    className="group flex items-center justify-between p-3 bg-black/40 rounded border border-steel/30 hover:border-primary/40 transition-colors"
                    data-testid={`doc-row-${doc.id}`}
                  >
                    <button
                      onClick={() => withFile(doc, setPreviewDoc)}
                      disabled={openingId === doc.id}
                      className="flex items-center gap-2 flex-1 min-w-0 text-left"
                    >
                      {openingId === doc.id ? <Loader2 className="w-5 h-5 text-primary shrink-0 animate-spin" /> : <FileText className="w-5 h-5 text-primary shrink-0" />}
                      <div className="text-xs min-w-0">
                        <p className="text-slate-200 font-medium truncate">{doc.name}</p>
                        <p className="text-slate-500 uppercase tracking-wider text-[10px]">
                          {doc.category} · {formatBytes(doc.size)}
                        </p>
                      </div>
                    </button>
                    <div className="flex items-center gap-1 opacity-60 group-hover:opacity-100 transition-opacity">
                      <button
                        onClick={() => withFile(doc, handleDownloadDoc)}
                        disabled={openingId === doc.id}
                        className="p-1.5 hover:bg-steel/30 rounded text-slate-400 hover:text-primary"
                        title="Download"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDeleteDoc(doc)}
                        className="p-1.5 hover:bg-red-500/20 rounded text-slate-400 hover:text-red-400"
                        title="Delete"
                        data-testid={`doc-delete-${doc.id}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}

                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.txt"
                  onChange={onFileSelected}
                  data-testid="doc-file-input"
                />
                <button 
                  onClick={handleUploadDoc}
                  disabled={isUploading}
                  className="w-full py-3 border-2 border-dashed border-steel/50 rounded text-slate-500 text-xs font-bold uppercase hover:border-primary/50 hover:text-primary transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                  data-testid="upload-doc-btn"
                >
                  {isUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                  {isUploading ? "Uploading..." : "Upload New Doc"}
                </button>
                <p className="text-[10px] text-slate-500 text-center -mt-1">PDF, PNG, JPG, DOC · Max 2MB</p>
              </div>
            </div>
          </aside>

          {/* Main Content */}
          <section className="lg:col-span-9 space-y-8">
            {/* Crew training checklist */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-slate-100 text-2xl font-bold flex items-center gap-2">
                  <Users className="w-6 h-6 text-primary" />
                  Crew Training Checklist
                </h2>
                </div>
              <p className="text-slate-400 text-sm">Teach these topics yourself, then mark them off. Lessons and videos are not included yet, and this is not a food safety certificate.</p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4" data-testid="training-modules">
                {trainingModulesState.map((module) => (
                  <div key={module.id} className="smoke rounded-xl overflow-hidden flex flex-col">
                    <div className="p-5 flex flex-col flex-1">
                      <h4 className="text-slate-100 font-bold text-lg mb-2">{module.title}</h4>
                      <p className="text-slate-400 text-sm mb-4 flex-1">{module.description}</p>
                      <div className="flex items-center justify-between mt-auto pt-4 border-t border-steel/20">
                        {module.completed ? (
                          <>
                            <div className="flex items-center gap-2 text-xs text-green-500">
                              <CheckCircle className="w-4 h-4" />
                              <span>Marked as trained</span>
                            </div>
                            <button
                              type="button" onClick={() => setTrained(module, false)} disabled={savingModuleId === module.id}
                              className="text-xs text-slate-400 underline hover:text-white disabled:opacity-50" data-testid={`untrain-btn-${module.id}`}
                            >
                              Undo
                            </button>
                          </>
                        ) : (
                          <>
                            <span className="text-xs text-slate-400">Not marked yet</span>
                            <button 
                              onClick={() => setTrained(module, true)}
                              disabled={savingModuleId === module.id}
                              className="bg-primary text-[#0D0D0D] text-xs font-bold uppercase tracking-wider px-4 py-2 rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50 flex items-center gap-2" 
                              data-testid={`train-btn-${module.id}`}
                            >
                              {savingModuleId === module.id ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
                              {savingModuleId === module.id ? "Saving..." : "Mark as Trained"}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Emergency Procedures */}
            <div className="bg-red-500/5 border border-red-500/20 rounded-xl p-6 lg:p-8 flex flex-col lg:flex-row gap-4 lg:items-center justify-between" data-testid="emergency-section">
              <div className="flex items-center gap-6">
                <div className="bg-red-500/20 p-4 rounded-full">
                  <AlertTriangle className="w-10 h-10 text-red-500" />
                </div>
                <div>
                  <h3 className="text-red-500 text-xl font-bold">Emergency Procedures</h3>
                  <p className="text-slate-400 text-sm max-w-md">
                    Keep your own plan for fire, gas leaks and breakdowns here, and go over it with your crew.
                  </p>
                </div>
              </div>
              <button 
                onClick={() => { setActiveCategory("emergency"); handleUploadDoc(); }}
                className="bg-red-500 text-white font-bold px-6 py-3 rounded-lg hover:bg-red-600 transition-colors uppercase tracking-widest text-sm shadow-lg shadow-red-500/10"
              >
                Upload Your Plan
              </button>
            </div>
          </section>
        </div>
      </main>

      {/* Footer */}
      <footer className="mt-auto px-4 lg:px-10 py-6 smoke-bar border-t border-white/10 text-slate-500 text-sm flex justify-between items-center">
        <div className="flex items-center gap-2">
          © {new Date().getFullYear()} Foodtruck Apollo - Phase 6: Crew Quarters
        </div>
        <div className="flex gap-6">
          <SupportLink />
        </div>
      </footer>

      {/* Doc Preview Modal */}
      {previewDoc && (
        <div 
          className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm flex items-center justify-center p-6"
          onClick={() => setPreviewDoc(null)}
          data-testid="doc-preview-modal"
        >
          <div 
            className="bg-industrial border border-steel/40 rounded-xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-4 border-b border-steel/30">
              <div className="flex items-center gap-3 min-w-0">
                <FileText className="w-5 h-5 text-primary shrink-0" />
                <h3 className="text-slate-100 font-bold truncate">{previewDoc.name}</h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleDownloadDoc(previewDoc)}
                  className="px-3 py-1.5 bg-primary text-[#0D0D0D] text-xs font-bold uppercase tracking-wider rounded hover:bg-primary/90 flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </button>
                <button
                  onClick={() => setPreviewDoc(null)}
                  className="p-2 text-slate-400 hover:text-white"
                  aria-label="Close"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-black/40 p-2">
              {previewDoc.file_type?.startsWith("image/") ? (
                <img src={previewDoc.data_url} alt={previewDoc.name} className="max-w-full mx-auto" />
              ) : previewDoc.file_type === "application/pdf" ? (
                <iframe src={previewDoc.data_url} title={previewDoc.name} className="w-full h-[70vh] bg-white rounded" />
              ) : (
                <div className="p-12 text-center text-slate-400">
                  <FileText className="w-16 h-16 mx-auto mb-4 opacity-40" />
                  <p>Preview not available for this file type.</p>
                  <p className="text-xs text-slate-500 mt-2">Click Download to open it.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CrewQuartersTraining;
