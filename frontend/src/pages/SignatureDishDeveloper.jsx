import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Utensils, ChevronRight, BookOpen, Trash2, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import SEO from "@/components/SEO";
import SupportLink from "@/components/SupportLink";
import { apiClient } from "@/lib/api";

const SignatureDishDeveloper = () => {
  const [dishName, setDishName] = useState("");
  const [narrative, setNarrative] = useState("");
  const [primaryComponent, setPrimaryComponent] = useState("");
  const [xFactor, setXFactor] = useState("");
  const [flavorProfiles, setFlavorProfiles] = useState([]);
  const [isSaving, setIsSaving] = useState(false);
  const [newProfile, setNewProfile] = useState("");
  const [showProfileInput, setShowProfileInput] = useState(false);

  // Load saved dish on mount
  useEffect(() => {
    const loadSavedDish = async () => {
      try {
        const data = await apiClient.getLatestDish();
        if (data && data.name) {
          setDishName(data.name);
          if (data.narrative) setNarrative(data.narrative);
          if (data.primary_component) setPrimaryComponent(data.primary_component);
          if (data.x_factor) setXFactor(data.x_factor);
          if (data.flavor_profiles) setFlavorProfiles(data.flavor_profiles);
          toast.success("Dish loaded", { description: "Your saved dish has been restored." });
        }
      } catch (error) {
        if (error.status !== 401) toast.error("Saved dish not loaded", { description: error.message });
      }
    };
    loadSavedDish();
  }, []);

  const addFlavorProfile = () => {
    if (newProfile.trim()) {
      setFlavorProfiles([...flavorProfiles, newProfile.toUpperCase().trim()]);
      setNewProfile("");
      setShowProfileInput(false);
      toast.success("Flavor profile added");
    }
  };

  const removeFlavorProfile = (index) => {
    setFlavorProfiles(flavorProfiles.filter((_, i) => i !== index));
  };

  const handleSave = async () => {
    if (!dishName.trim() || !narrative.trim() || !primaryComponent.trim()) {
      toast.error("Almost there", { description: "Give the dish a name, a story, and a main ingredient. The chef panel reads all three." });
      return;
    }
    setIsSaving(true);
    try {
      await apiClient.saveDish({
        name: dishName.trim(),
        narrative,
        primary_component: primaryComponent,
        x_factor: xFactor,
        flavor_profiles: flavorProfiles,
        status: "draft",
      });
      toast.success("Dish saved", { description: "The chef panel will use this version." });
    } catch (error) {
      toast.error("Failed to save", { description: error.message });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDiscard = () => {
    if (dishName || narrative || primaryComponent || xFactor) {
      if (window.confirm("Clear this page? A dish you have already saved stays in your account.")) {
        setDishName("");
        setNarrative("");
        setPrimaryComponent("");
        setXFactor("");
        setFlavorProfiles([]);
        toast.info("Page cleared");
      }
    } else {
      toast.info("The page is already clear");
    }
  };

  return (
    <div className="relative flex h-auto min-h-screen w-full flex-col overflow-x-hidden bg-transparent font-work text-slate-100 antialiased">
      <SEO 
        title="Signature Dish Developer"
        description="Create your food truck's hero item with industrial-luxe precision. Build dish narratives, highlight ingredients, and craft your brand's calling card."
        url="/signature-dish"
      />
      {/* Header */}
      <header className="flex items-center justify-between smoke-bar border-b border-white/10 px-4 sm:px-6 lg:px-10 py-3 sticky top-0 z-50">
        <div className="flex items-center gap-8">
          <div className="flex items-center gap-4 text-primary">
            <Utensils className="w-8 h-8" />
            <h2 className="text-slate-100 text-lg font-bold leading-tight tracking-[-0.015em]">Foodtruck Apollo</h2>
          </div>
          <nav className="hidden md:flex items-center gap-9">
            <Link to="/dashboard" className="text-slate-100 hover:text-primary transition-colors text-sm font-medium">Dashboard</Link>
            <Link to="/recipe-builder" className="text-slate-100 hover:text-primary transition-colors text-sm font-medium">Recipe Builder</Link>
            <Link to="/scaling-prep" className="text-slate-100 hover:text-primary transition-colors text-sm font-medium">Scaling Calculator</Link>
            <Link to="/break-even" className="text-slate-100 hover:text-primary transition-colors text-sm font-medium">Analytics</Link>
          </nav>
        </div>
      </header>

      {/* Main */}
      <main className="flex-1 px-4 lg:px-40 py-8">
        {/* Breadcrumb */}
        <nav className="flex flex-wrap gap-2 items-center mb-6 text-slate-400">
          <Link to="/dashboard" className="hover:text-primary transition-colors text-sm font-medium">Menu &amp; Recipes</Link>
          <ChevronRight className="w-3 h-3" />
          <span className="hover:text-primary transition-colors text-sm font-medium">Signature Dish Developer</span>
          <ChevronRight className="w-3 h-3" />
          <span className="text-slate-100 text-sm font-medium">Create New Hero Item</span>
        </nav>

        {/* Title Section */}
        <div className="flex flex-wrap justify-between items-end gap-6 mb-12">
          <div className="flex flex-col gap-2">
            <h1 className="text-slate-100 text-5xl font-black leading-tight tracking-tight uppercase">
              Signature Dish <span className="text-primary-dark">Developer</span>
            </h1>
            <p className="text-slate-400 text-lg max-w-2xl">
              Perfect your food truck's hero item with industrial-luxe precision. Your signature dish is your brand's calling card.
            </p>
          </div>
        </div>

        {/* Content Grid */}
        <div className="max-w-4xl">
          <div className="space-y-10">
            {/* Dish Narrative */}
            <section className="smoke p-5 sm:p-8 rounded-xl" data-testid="dish-narrative-section">
              <div className="flex items-center gap-3 mb-6">
                <BookOpen className="w-6 h-6 text-primary-dark" />
                <h2 className="text-primary-dark text-2xl font-bold uppercase tracking-wider">Dish Narrative</h2>
              </div>
              <div className="flex flex-col gap-4">
                <label className="flex flex-col gap-2">
                  <span className="text-slate-100 text-base font-semibold">Dish name</span>
                  <input
                    type="text" value={dishName} maxLength={120} onChange={(e) => setDishName(e.target.value)}
                    className="w-full rounded-lg text-slate-100 border border-steel bg-black/40 focus:border-primary placeholder:text-slate-500 px-4 py-3 text-base outline-none transition-colors"
                    placeholder="e.g. Short Rib Street Tacos"
                    data-testid="dish-name-input"
                  />
                </label>
                <label className="flex flex-col gap-2">
                  <p className="text-slate-100 text-base font-semibold">The Story Behind the Dish</p>
                  <textarea
                    value={narrative}
                    maxLength={500}
                    onChange={(e) => setNarrative(e.target.value)}
                    className="w-full rounded-lg text-slate-100 focus:ring-primary/50 border border-steel bg-black/40 focus:border-primary min-h-40 placeholder:text-slate-500 p-4 text-base leading-relaxed outline-none transition-colors"
                    placeholder="Describe the inspiration, heritage, and unique flair of this signature item..."
                    data-testid="dish-narrative-input"
                  />
                </label>
                <p className="text-xs text-slate-500">{narrative.length} / 500 characters</p>
              </div>
            </section>

            {/* Ingredient Highlights */}
            <section className="smoke p-5 sm:p-8 rounded-xl" data-testid="ingredient-section">
              <div className="flex items-center gap-3 mb-6">
                <Utensils className="w-6 h-6 text-primary-dark" />
                <h2 className="text-primary-dark text-2xl font-bold uppercase tracking-wider">Ingredient Highlights</h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="flex flex-col gap-2">
                  <p className="text-sm font-semibold uppercase tracking-tighter text-slate-400">Primary Component *</p>
                  <input
                    type="text"
                    value={primaryComponent}
                    onChange={(e) => setPrimaryComponent(e.target.value)}
                    className="bg-black/40 border border-steel focus:border-primary rounded-lg text-slate-100 px-4 py-3 outline-none transition-colors"
                    placeholder="e.g. 48-hour Braised Short Rib"
                    data-testid="primary-component-input"
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <p className="text-sm font-semibold uppercase tracking-tighter text-slate-400">The 'X' Factor</p>
                  <input
                    type="text"
                    value={xFactor}
                    onChange={(e) => setXFactor(e.target.value)}
                    className="bg-black/40 border border-steel focus:border-primary rounded-lg text-slate-100 px-4 py-3 outline-none transition-colors"
                    placeholder="e.g. House-made Yuzu Chimichurri"
                    data-testid="x-factor-input"
                  />
                </div>
                <div className="md:col-span-2 flex flex-col gap-2">
                  <p className="text-sm font-semibold uppercase tracking-tighter text-slate-400">Flavor Profile Notes</p>
                  <div className="flex gap-2 flex-wrap">
                    {flavorProfiles.map((profile, index) => (
                      <span 
                        key={`${profile}-${index}`} 
                        className="px-3 py-1 bg-primary-dark/20 border border-primary-dark/40 rounded-full text-xs font-bold text-primary-dark flex items-center gap-2 group"
                      >
                        {profile}
                        <button 
                          onClick={() => removeFlavorProfile(index)}
                          aria-label={`Remove ${profile}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                    {showProfileInput ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={newProfile}
                          onChange={(e) => setNewProfile(e.target.value)}
                          onKeyDown={(e) => e.key === "Enter" && addFlavorProfile()}
                          className="px-3 py-1 border border-primary rounded-full text-xs font-bold bg-transparent text-white outline-none w-24"
                          placeholder="Type..."
                          autoFocus
                        />
                        <button onClick={addFlavorProfile} className="text-primary text-xs font-bold">Add</button>
                        <button onClick={() => setShowProfileInput(false)} className="text-slate-500 text-xs">Cancel</button>
                      </div>
                    ) : (
                      <button 
                        onClick={() => setShowProfileInput(true)}
                        className="px-3 py-1 border border-dashed border-steel rounded-full text-xs font-bold text-slate-500 hover:text-slate-300 hover:border-slate-300 transition-colors"
                        data-testid="add-profile-btn"
                      >
                        + ADD PROFILE
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </section>
          </div>

        </div>

        {/* Action Buttons */}
        <div className="mt-12 pt-8 border-t border-industrial-gray flex justify-between items-center">
          <button 
            onClick={handleDiscard}
            className="text-slate-500 hover:text-slate-300 transition-colors flex items-center gap-2"
          >
            <Trash2 className="w-5 h-5" />
            Clear page
          </button>
          <button
            onClick={handleSave}
            disabled={isSaving}
            className="px-8 py-3 rounded-lg bg-primary text-[#0D0D0D] font-bold hover:brightness-110 transition-all disabled:opacity-50 flex items-center gap-2"
            data-testid="save-dish-btn"
          >
            {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
            {isSaving ? "Saving..." : "Save Dish"}
          </button>
        </div>
      </main>

      {/* Footer */}
      <footer className="px-4 lg:px-40 py-10 bg-black/40 text-slate-500 text-xs uppercase tracking-[0.2em] border-t border-industrial-gray mt-10">
        <div className="flex flex-col md:flex-row justify-between items-center gap-4">
          <p>© {new Date().getFullYear()} Foodtruck Apollo</p>
          <div className="flex gap-8">
            <Link to="/dashboard" className="hover:text-primary transition-colors">Dashboard</Link>
            <Link to="/crew-quarters" className="hover:text-primary transition-colors">Training</Link>
            <SupportLink className="hover:text-primary transition-colors" />
          </div>
        </div>
      </footer>
    </div>
  );
};

export default SignatureDishDeveloper;
