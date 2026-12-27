import React, { useState, useRef, useEffect } from "react";
import { Link } from "react-router-dom";
import { 
  Truck, Save, ArrowLeft, Search, AlertTriangle, CheckCircle, 
  Loader2, Trash2, RotateCw, ZoomIn, ZoomOut,
  Flame, Snowflake, Wrench, Droplets, Wind, Coffee, UtensilsCrossed, Zap,
  Download, ChevronUp, ChevronDown, ChevronLeft, ChevronRight
} from "lucide-react";
import { toast } from "sonner";
import SEO from "@/components/SEO";
import EquipmentPlanDiagram from "@/components/EquipmentPlanDiagram";
import { useAuth } from "@/contexts/AuthContext";
import TruckPicker from "@/components/TruckPicker";
import { useWallet } from "@/hooks/useWallet";
import { useTrucks } from "@/hooks/useTrucks";
import { apiClient } from "@/lib/api";
import {
  clampPlacement,
  findFirstAvailablePosition,
  findUncoveredHeat,
  getEquipmentDimensions,
  isOverhead,
  placementCollides,
} from "@/lib/kitchenGeometry.mjs";

// ============================================================================
// EQUIPMENT CATALOG
// ============================================================================
const equipmentCatalog = {
  "Cooking": [
    { id: "griddle_24", name: "24\" Flat Top Griddle", w: 24, d: 24, cost: 1200, needsHood: true, icon: "🔥" },
    { id: "griddle_36", name: "36\" Flat Top Griddle", w: 36, d: 24, cost: 1600, needsHood: true, icon: "🔥" },
    { id: "griddle_48", name: "48\" Flat Top Griddle", w: 48, d: 24, cost: 2200, needsHood: true, icon: "🔥" },
    { id: "fryer_single", name: "Single Fryer", w: 14, d: 16, cost: 800, needsHood: true, icon: "🍟" },
    { id: "fryer_double", name: "Double Fryer", w: 24, d: 16, cost: 1400, needsHood: true, icon: "🍟" },
    { id: "charbroiler_24", name: "24\" Charbroiler", w: 24, d: 24, cost: 1100, needsHood: true, icon: "🥩" },
    { id: "charbroiler_36", name: "36\" Charbroiler", w: 36, d: 24, cost: 1500, needsHood: true, icon: "🥩" },
    { id: "range_2burner", name: "2-Burner Range", w: 12, d: 24, cost: 600, needsHood: true, icon: "🔥" },
    { id: "range_4burner", name: "4-Burner Range", w: 24, d: 24, cost: 900, needsHood: true, icon: "🔥" },
    { id: "range_6burner", name: "6-Burner Range", w: 36, d: 24, cost: 1300, needsHood: true, icon: "🔥" },
    { id: "convection_half", name: "Convection Oven (Half)", w: 24, d: 24, cost: 2500, needsHood: true, icon: "🌡️" },
    { id: "convection_full", name: "Convection Oven (Full)", w: 36, d: 36, cost: 4000, needsHood: true, icon: "🌡️" },
    { id: "pizza_deck", name: "Pizza Deck Oven", w: 36, d: 36, cost: 3500, needsHood: true, icon: "🍕" },
    { id: "microwave", name: "Commercial Microwave", w: 18, d: 18, cost: 500, icon: "📡" },
  ],
  "Refrigeration": [
    { id: "undercounter_fridge_1", name: "Under-Counter Fridge (1-Door)", w: 27, d: 24, cost: 1800, icon: "❄️" },
    { id: "undercounter_fridge_2", name: "Under-Counter Fridge (2-Door)", w: 48, d: 24, cost: 2800, icon: "❄️" },
    { id: "undercounter_freezer", name: "Under-Counter Freezer", w: 27, d: 24, cost: 2200, icon: "🧊" },
    { id: "sandwich_prep_48", name: "Sandwich Prep Table (48\")", w: 48, d: 30, cost: 2400, icon: "🥪" },
    { id: "sandwich_prep_60", name: "Sandwich Prep Table (60\")", w: 60, d: 30, cost: 2900, icon: "🥪" },
    { id: "pizza_prep", name: "Pizza Prep Table (67\")", w: 67, d: 30, cost: 3200, icon: "🍕" },
    { id: "display_case", name: "Refrigerated Display Case", w: 36, d: 24, cost: 1600, icon: "🧁" },
    { id: "ice_bin", name: "Ice Bin (Drop-In)", w: 18, d: 18, cost: 400, icon: "🧊" },
    { id: "ice_machine", name: "Ice Machine (Under-Counter)", w: 24, d: 24, cost: 2000, icon: "🧊" },
  ],
  "Prep & Tables": [
    { id: "table_24", name: "Work Table (24×24)", w: 24, d: 24, cost: 200, icon: "🔲" },
    { id: "table_36", name: "Work Table (36×24)", w: 36, d: 24, cost: 280, icon: "🔲" },
    { id: "table_48", name: "Work Table (48×24)", w: 48, d: 24, cost: 350, icon: "🔲" },
    { id: "table_72", name: "Work Table (72×24)", w: 72, d: 24, cost: 450, icon: "🔲" },
    { id: "shelf_wall", name: "Wall-Mount Shelf (36\")", w: 36, d: 12, cost: 150, overhead: true, icon: "📦" },
    { id: "sheet_rack", name: "Sheet Pan Rack", w: 20, d: 26, cost: 300, icon: "🍳" },
    { id: "wire_shelf", name: "Wire Shelving Unit", w: 36, d: 18, cost: 200, icon: "📚" },
  ],
  "Sinks & Plumbing": [
    { id: "sink_3comp", name: "3-Compartment Sink", w: 60, d: 24, cost: 1200, required: true, icon: "🚰" },
    { id: "sink_hand", name: "Hand Wash Sink", w: 14, d: 10, cost: 300, required: true, icon: "🧼" },
    { id: "water_heater", name: "Hot Water Heater (6-Gal)", w: 12, d: 12, cost: 400, icon: "🔥" },
    { id: "water_tank_fresh", name: "Fresh Water Tank (50-Gal)", w: 24, d: 24, cost: 500, icon: "💧" },
    { id: "water_tank_gray", name: "Gray Water Tank (50-Gal)", w: 24, d: 24, cost: 500, icon: "💧" },
  ],
  "Ventilation": [
    { id: "hood_4ft", name: "Exhaust Hood (4')", w: 48, d: 30, cost: 2500, overhead: true, icon: "💨" },
    { id: "hood_6ft", name: "Exhaust Hood (6')", w: 72, d: 30, cost: 3200, overhead: true, icon: "💨" },
    { id: "hood_8ft", name: "Exhaust Hood (8')", w: 96, d: 30, cost: 4000, overhead: true, icon: "💨" },
    { id: "fire_ext", name: "Fire Extinguisher (K-Class)", w: 8, d: 8, cost: 150, required: true, icon: "🧯" },
  ],
  "Beverage": [
    { id: "espresso", name: "Espresso Machine (2-Group)", w: 24, d: 24, cost: 6000, icon: "☕" },
    { id: "coffee_brewer", name: "Pour-Over Coffee Brewer", w: 18, d: 18, cost: 800, icon: "☕" },
    { id: "tea_dispenser", name: "Iced Tea Dispenser", w: 12, d: 12, cost: 200, icon: "🧊" },
    { id: "fountain", name: "Fountain Drink (6-Valve)", w: 24, d: 24, cost: 3500, icon: "🥤" },
    { id: "smoothie", name: "Smoothie Machine (Dual)", w: 18, d: 18, cost: 1800, icon: "🍹" },
    { id: "soft_serve", name: "Soft-Serve Machine", w: 24, d: 30, cost: 4500, icon: "🍦" },
  ],
  "Serving": [
    { id: "heat_lamp", name: "Heat Lamp Station", w: 36, d: 18, cost: 400, icon: "💡" },
    { id: "warming_drawer", name: "Warming Drawer", w: 24, d: 24, cost: 600, icon: "🔥" },
    { id: "hot_cabinet", name: "Hot Holding Cabinet", w: 24, d: 24, cost: 1200, icon: "🔥" },
    { id: "steam_table", name: "Steam Table (4-Well)", w: 48, d: 24, cost: 1500, icon: "🍲" },
    { id: "pos_terminal", name: "POS Terminal Stand", w: 16, d: 16, cost: 300, icon: "💳" },
    { id: "ticket_rail", name: "Order Ticket Rail", w: 36, d: 4, cost: 50, icon: "📋" },
  ],
};

const allEquipment = Object.values(equipmentCatalog).flat();
const equipmentById = Object.fromEntries(allEquipment.map((equipment) => [equipment.id, equipment]));

// Floor plan dimensions based on truck model (in inches)
const truckInteriors = {
  step_van_classic: { width: 168, depth: 84, name: "Step Van Classic" },
  step_van_modern: { width: 192, depth: 84, name: "Step Van Modern" },
  cargo_van: { width: 120, depth: 66, name: "Cargo Van" },
  trailer: { width: 192, depth: 84, name: "Food Trailer" },
  flatbed: { width: 168, depth: 90, name: "Flatbed Build-Out" },
  vintage: { width: 120, depth: 72, name: "Vintage / Retro" },
};

const MOVES = [
  { key: "ArrowLeft", label: "Move left", icon: ChevronLeft, by: [-1, 0] },
  { key: "ArrowUp", label: "Move up", icon: ChevronUp, by: [0, -1] },
  { key: "ArrowDown", label: "Move down", icon: ChevronDown, by: [0, 1] },
  { key: "ArrowRight", label: "Move right", icon: ChevronRight, by: [1, 0] },
];

// ============================================================================
// MAIN COMPONENT
// ============================================================================
const KitchenBuilder = () => {
  const { user } = useAuth();
  const { wallet } = useWallet();
  const truckChoice = useTrucks();
  const { truckId, ready: trucksReady } = truckChoice;
  const [unsaved, setUnsaved] = useState(false);
  const [truckModel, setTruckModel] = useState("step_van_classic");
  const [placedEquipment, setPlacedEquipment] = useState([]);
  const [selectedItem, setSelectedItem] = useState(null);
  const [draggedItem, setDraggedItem] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [activeCategory, setActiveCategory] = useState("Cooking");
  const [isSaving, setIsSaving] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [zoom, setZoom] = useState(() => (
    // Start small enough to see the whole truck on a phone.
    window.innerWidth < 1024 ? Math.max(0.5, Math.round((window.innerWidth / 520) * 10) / 10) : 1
  ));
  const [showValidation, setShowValidation] = useState(false);
  
  const floorPlanRef = useRef(null);
  const placementCounterRef = useRef(0);
  const placedEquipmentRef = useRef([]);
  const suppressClickRef = useRef(false);
  const loadedTruckRef = useRef(undefined);
  const [loadError, setLoadError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const interior = truckInteriors[truckModel];
  const GRID_SIZE = 6; // 6-inch grid

  const createPlacementId = (equipmentId) => {
    placementCounterRef.current += 1;
    return `${equipmentId}_${Date.now()}_${placementCounterRef.current}`;
  };

  const commitPlacedEquipment = (nextValue) => {
    const next = typeof nextValue === "function"
      ? nextValue(placedEquipmentRef.current)
      : nextValue;
    placedEquipmentRef.current = next;
    setPlacedEquipment(next);
    setUnsaved(true);
  };

  // Restore the last saved layout for signed-in owners
  useEffect(() => {
    if (!user || !trucksReady) return undefined;
    let current = true;
    if (loadedTruckRef.current !== undefined && loadedTruckRef.current !== truckId) {
      // Another truck was chosen: clear the floor before loading its own kitchen.
      commitPlacedEquipment([]);
      setSelectedItem(null);
      setUnsaved(false);
    }
    loadedTruckRef.current = truckId;
    setLoadError("");
    apiClient.getLatestKitchenLayout(truckId)
      .then((layout) => {
        // Never replace equipment the owner has already started placing.
        if (!current || !layout || !truckInteriors[layout.truck_model] || placedEquipmentRef.current.length) return;
        setTruckModel(layout.truck_model);
        commitPlacedEquipment(layout.equipment.filter((item) => equipmentById[item.equipmentId]));
        setUnsaved(false);
        toast.success("Layout loaded", { description: "Your saved kitchen has been restored." });
      })
      // Saving stays off until the saved kitchen loads, so an empty floor cannot replace it.
      .catch((error) => { if (current) setLoadError(error.message); });
    return () => { current = false; };
  }, [user, truckId, trucksReady, loadAttempt]);

  // Calculate total cost
  const totalCost = placedEquipment.reduce((sum, item) => {
    const catalogItem = equipmentById[item.equipmentId];
    return sum + (catalogItem?.cost || 0);
  }, 0);

  // Calculate space utilization
  const totalArea = interior.width * interior.depth;
  const usedArea = placedEquipment.reduce((sum, item) => {
    const catalogItem = equipmentById[item.equipmentId];
    return catalogItem && !catalogItem.overhead ? sum + catalogItem.w * catalogItem.d : sum;
  }, 0);
  // Hoods and wall shelves are drawn first so the equipment below stays clickable.
  const drawOrder = [...placedEquipment].sort((a, b) => (
    Number(isOverhead(equipmentById[b.equipmentId])) - Number(isOverhead(equipmentById[a.equipmentId]))
  ));
  const utilization = Math.round((usedArea / totalArea) * 100);

  // Validate layout
  const validateLayout = () => {
    const issues = [];
    // Check required items
    const requiredItems = allEquipment.filter(e => e.required);
    requiredItems.forEach(req => {
      const hasItem = placedEquipment.some(p => p.equipmentId === req.id);
      if (!hasItem) {
        issues.push({ type: "error", message: `Missing required: ${req.name}` });
      }
    });
    
    findUncoveredHeat({ placedEquipment, equipmentById }).forEach((equipment) => {
      issues.push({ type: "warning", message: `${equipment.name} is not fully under one exhaust hood` });
    });
    
    return issues;
  };

  const validationIssues = validateLayout();

  // Handle drag start from catalog
  // placement and grab are set when the equipment is already on the floor and being moved.
  const handleDragStart = (equipment, placement = null, grab = { x: 0, y: 0 }) => {
    suppressClickRef.current = true;
    setDraggedItem({ equipment, placement, grab });
  };

  const handleDragEnd = () => {
    setDraggedItem(null);
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 0);
  };

  const addPlacement = (equipment, position) => {
    const newItem = {
      id: createPlacementId(equipment.id),
      equipmentId: equipment.id,
      x: position.x,
      y: position.y,
      rotation: position.rotation || 0,
    };
    commitPlacedEquipment((current) => [...current, newItem]);
    setSelectedItem(newItem.id);
    toast.success(`${equipment.name} placed!`);
  };

  const handleQuickAdd = (equipment) => {
    const position = findFirstAvailablePosition({
      equipment,
      placedEquipment: placedEquipmentRef.current,
      equipmentById,
      interior,
      gridSize: GRID_SIZE,
    });

    if (!position) {
      toast.error("No open space", {
        description: `${equipment.name} does not fit in the remaining floor plan.`,
      });
      return;
    }

    addPlacement(equipment, position);
  };

  // Moves or turns equipment that is already on the floor. Returns false when it would not fit there.
  const updatePlacement = (placement, change) => {
    const equipment = equipmentById[placement.equipmentId];
    const target = { ...placement, ...change };
    const position = clampPlacement({ x: target.x, y: target.y, equipment, rotation: target.rotation, interior, gridSize: GRID_SIZE });
    if (!position || placementCollides({
      candidate: position,
      candidateEquipment: equipment,
      placedEquipment: placedEquipmentRef.current,
      equipmentById,
      ignorePlacementId: placement.id,
    })) return false;
    commitPlacedEquipment((items) => items.map((item) => (
      item.id === placement.id ? { ...item, x: position.x, y: position.y, rotation: target.rotation } : item
    )));
    return true;
  };

  // Handle drop on floor plan
  const handleDrop = (e) => {
    if (!draggedItem || !floorPlanRef.current) return;
    const { equipment, placement, grab } = draggedItem;
    setDraggedItem(null);

    const rect = floorPlanRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (interior.width / rect.width) - grab.x;
    const y = (e.clientY - rect.top) * (interior.depth / rect.height) - grab.y;

    if (placement) {
      if (updatePlacement(placement, { x, y })) setSelectedItem(placement.id);
      else toast.error("No room there", { description: "Equipment cannot overlap." });
      return;
    }

    const position = clampPlacement({ x, y, equipment, interior, gridSize: GRID_SIZE });
    if (!position) {
      toast.error("Equipment does not fit", { description: `${equipment.name} is larger than this truck interior.` });
      return;
    }
    if (placementCollides({
      candidate: position, candidateEquipment: equipment, placedEquipment: placedEquipmentRef.current, equipmentById,
    })) {
      toast.error("No room there", { description: "Equipment cannot overlap." });
      return;
    }
    addPlacement(equipment, position);
  };

  // One grid square at a time, for phones and keyboards where dragging does not work.
  const nudge = (placementId, [dx, dy]) => {
    const placement = placedEquipmentRef.current.find((item) => item.id === placementId);
    if (!placement) return;
    if (!updatePlacement(placement, { x: placement.x + dx * GRID_SIZE, y: placement.y + dy * GRID_SIZE })) {
      toast.error("Something is in the way", { id: "nudge-blocked", description: "Move the other piece first." });
    }
  };

  // Delete selected item
  const handleDelete = () => {
    if (!selectedItem) return;
    commitPlacedEquipment((items) => items.filter(item => item.id !== selectedItem));
    setSelectedItem(null);
    toast.info("Equipment removed");
  };

  // Export to PDF
  const handleExportPDF = async () => {
    setIsExporting(true);
    try {
      const { exportKitchenLayoutToPDF } = await import("@/lib/pdfExport");
      const equipmentList = placedEquipment.map(item => {
        const catalogItem = equipmentById[item.equipmentId];
        return {
          name: catalogItem?.name || 'Unknown',
          price: catalogItem?.cost || 0
        };
      });
      
      await exportKitchenLayoutToPDF(
        { equipment: equipmentList, truckModel, totalCost, utilization },
        floorPlanRef.current
      );
      toast.success("PDF exported!", { description: "Kitchen layout PDF downloaded." });
    } catch (error) {
      toast.error("Export failed", { description: error.message });
    } finally {
      setIsExporting(false);
    }
  };

  // Rotate selected item
  const handleRotate = () => {
    const current = placedEquipmentRef.current.find((item) => item.id === selectedItem);
    if (current && !updatePlacement(current, { rotation: (current.rotation + 90) % 360 })) {
      toast.error("Cannot rotate here", { description: "Move or remove nearby equipment, then try again." });
    }
  };

  // Save layout
  const handleSave = async () => {
    setIsSaving(true);
    try {
      await apiClient.saveKitchenLayout(
        { truck_model: truckModel, equipment: placedEquipment, estimated_cost: totalCost }, truckId,
      );
      setUnsaved(false);
      toast.success("Layout saved!", { description: "Your kitchen configuration has been saved." });
    } catch (error) {
      toast.error("Failed to save", { description: error.message });
    } finally {
      setIsSaving(false);
    }
  };

  // Filter equipment by search
  const filteredEquipment = Object.entries(equipmentCatalog).reduce((acc, [category, items]) => {
    const filtered = items.filter(item => 
      item.name.toLowerCase().includes(searchTerm.toLowerCase())
    );
    if (filtered.length > 0) {
      acc[category] = filtered;
    }
    return acc;
  }, {});

  // Category icons
  const categoryIcons = {
    "Cooking": Flame,
    "Refrigeration": Snowflake,
    "Prep & Tables": Wrench,
    "Sinks & Plumbing": Droplets,
    "Ventilation": Wind,
    "Beverage": Coffee,
    "Serving": UtensilsCrossed,
  };

  return (
    <div className="min-h-screen bg-transparent text-white font-sans">
      <SEO 
        title="Kitchen Builder - Equipment Layout"
        description="Design your food truck kitchen layout. Click or drag commercial equipment, verify fit, and run practical planning checks."
        url="/kitchen-builder"
      />
      
      {/* Header */}
      <header className="smoke-bar border-b border-white/10 sticky top-0 z-50">
        <div className="max-w-[1800px] mx-auto px-4 lg:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link to="/dashboard" className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#EC5B13] flex items-center justify-center">
                <Truck className="w-4 h-4 text-white" />
              </div>
            </Link>
            <div>
              <h1 className="font-heading text-lg font-bold">Kitchen Builder</h1>
            </div>
          </div>
          
          <div className="flex items-center gap-4">
            <Link to="/paint-shop" className="text-zinc-500 hover:text-white text-sm font-medium transition-colors flex items-center gap-1">
              <ArrowLeft className="w-4 h-4" /> Paint Shop
            </Link>
            <span className="text-[#EC5B13] text-sm font-bold border-b-2 border-[#EC5B13] pb-1">Kitchen Builder</span>
            <Link to="/dashboard" className="text-white/60 hover:text-white text-sm font-medium transition-colors">Dashboard</Link>
          </div>
          
          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowValidation(!showValidation)}
              className={`px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 transition-all ${
                validationIssues.length > 0 
                  ? "bg-amber-500/20 text-amber-400 border border-amber-500/30" 
                  : "bg-green-500/20 text-green-400 border border-green-500/30"
              }`}
            >
              {validationIssues.length > 0 ? <AlertTriangle className="w-4 h-4" /> : <CheckCircle className="w-4 h-4" />}
              {validationIssues.length} Issues
            </button>
            <button
              onClick={handleSave}
              disabled={isSaving || Boolean(loadError)}
              className="text-[#0D0D0D] px-5 py-2.5 bg-[#EC5B13] rounded-lg text-sm font-bold uppercase tracking-wide hover:bg-[#EC5B13]/90 transition-all flex items-center gap-2 disabled:opacity-50"
              data-testid="save-layout-btn"
            >
              {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {isSaving ? "Saving..." : "Save Layout"}
            </button>
          </div>
        </div>
      </header>
      {(wallet?.pro || truckChoice.trucks.length > 1) && (
        <div className="border-b border-white/5 px-4 lg:px-6 py-2"><TruckPicker {...truckChoice} hasUnsavedWork={unsaved && placedEquipment.length > 0} /></div>
      )}

      {loadError && (
        <div className="border-b border-amber-500/30 bg-amber-500/10 px-4 lg:px-6 py-3 text-sm" role="alert" data-testid="layout-load-error">
          <p className="font-semibold">Your saved kitchen did not load. Saving is off so it cannot be replaced by mistake.</p>
          <p className="mt-1 text-zinc-300">{loadError}</p>
          <button type="button" className="mt-2 min-h-[44px] rounded-lg bg-[#EC5B13] px-4 font-bold text-[#0D0D0D]" onClick={() => setLoadAttempt((count) => count + 1)}>Try again</button>
        </div>
      )}

      <div className="flex flex-col lg:flex-row max-w-[1800px] mx-auto">
        {/* Left Panel - Equipment Catalog */}
        <aside className="order-2 lg:order-none w-full lg:w-[320px] shrink-0 border-r border-white/10 h-[60vh] lg:h-[calc(100vh-73px)] overflow-y-auto custom-scrollbar smoke-bar">
          {/* Search */}
          <div className="p-4 border-b border-white/10">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/60" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search equipment..."
                className="w-full bg-white/5 border border-white/20 rounded-lg pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:border-[#EC5B13]"
              />
            </div>
          </div>
          
          {/* Category tabs */}
          <div className="p-4 border-b border-white/10">
            <div className="flex flex-wrap gap-1">
              {Object.keys(equipmentCatalog).map(cat => {
                const Icon = categoryIcons[cat] || Zap;
                return (
                  <button
                    key={cat}
                    onClick={() => setActiveCategory(cat)}
                    className={`px-2 py-1.5 text-[10px] font-bold uppercase rounded flex items-center gap-1 transition-all ${
                      activeCategory === cat ? "bg-[#EC5B13] text-[#0D0D0D]" : "bg-white/10 text-white/60 hover:bg-white/20"
                    }`}
                  >
                    <Icon className="w-3 h-3" />
                    {cat.split(" ")[0]}
                  </button>
                );
              })}
            </div>
          </div>
          
          {/* Equipment list */}
          <div className="p-4 space-y-2">
            {(searchTerm ? Object.values(filteredEquipment).flat() : equipmentCatalog[activeCategory] || []).map(item => (
              <div
                key={item.id}
                draggable
                onDragStart={() => handleDragStart(item)}
                onDragEnd={handleDragEnd}
                onClick={() => {
                  if (!suppressClickRef.current) handleQuickAdd(item);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    handleQuickAdd(item);
                  }
                }}
                role="button"
                tabIndex={0}
                className="p-3 bg-white/5 border border-white/10 rounded-lg cursor-grab hover:border-[#EC5B13]/50 hover:bg-white/10 focus:outline-none focus:ring-2 focus:ring-[#EC5B13] transition-all group"
                data-testid={`equipment-${item.id}`}
              >
                <div className="flex items-start gap-3">
                  <EquipmentPlanDiagram equipment={item} className="w-12 h-12 shrink-0 rounded-md" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-white truncate">{item.name}</p>
                    <p className="text-[10px] text-white/60">{item.w}" × {item.d}"</p>
                    <p className="text-[9px] uppercase tracking-wide text-[#EC5B13] mt-1">Click to place · drag to position</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-[#EC5B13]">${item.cost.toLocaleString()}</p>
                    {item.required && (
                      <span className="text-[8px] bg-amber-500/20 text-amber-400 px-1.5 py-0.5 rounded uppercase font-bold">Required</span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </aside>

        {/* Main Floor Plan Area */}
        <main className="order-1 lg:order-none w-full lg:w-auto lg:flex-1 min-w-0 h-[460px] sm:h-[420px] lg:h-[calc(100vh-73px)] bg-black/30 relative overflow-hidden">
          {/* Toolbar */}
          <div className="absolute top-4 left-4 right-4 flex flex-wrap items-center justify-between gap-2 z-20">
            <div className="flex items-center gap-2">
              {/* Truck model selector */}
              <select
                aria-label="Truck size"
                value={truckModel}
                onChange={(e) => {
                  if (placedEquipment.length && !window.confirm("Changing the truck size clears the equipment on the floor plan. Continue?")) return;
                  setTruckModel(e.target.value);
                  commitPlacedEquipment([]);
                  setSelectedItem(null);
                  setDraggedItem(null);
                }}
                className="bg-white/10 border border-white/20 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#EC5B13]"
              >
                {Object.entries(truckInteriors).map(([id, info]) => (
                  <option key={id} value={id}>{info.name} ({info.width/12}' × {info.depth/12}')</option>
                ))}
              </select>
            </div>
            
            <div className="flex flex-wrap items-center gap-2">
              {selectedItem && (
                <>
                  {MOVES.map(({ key, label, icon: Icon, by }) => (
                    <button key={key} type="button" onClick={() => nudge(selectedItem, by)} aria-label={label} title={label}
                      className="p-2 bg-white/10 rounded-lg hover:bg-white/20 transition-all" data-testid={`move-${key}`}>
                      <Icon className="w-5 h-5" />
                    </button>
                  ))}
                  <button
                    onClick={handleRotate}
                    className="p-2 bg-white/10 rounded-lg hover:bg-white/20 transition-all"
                    title="Rotate 90°"
                  >
                    <RotateCw className="w-5 h-5" />
                  </button>
                  <button
                    onClick={handleDelete}
                    className="p-2 bg-red-500/20 text-red-400 rounded-lg hover:bg-red-500/30 transition-all"
                    title="Delete"
                  >
                    <Trash2 className="w-5 h-5" />
                  </button>
                </>
              )}
              <div className="flex items-center gap-1 bg-white/10 rounded-lg p-1">
                <button aria-label="Zoom out" onClick={() => setZoom(Math.max(0.5, zoom - 0.1))} className="p-1.5 hover:bg-white/10 rounded">
                  <ZoomOut className="w-4 h-4" />
                </button>
                <span className="text-xs w-12 text-center">{Math.round(zoom * 100)}%</span>
                <button aria-label="Zoom in" onClick={() => setZoom(Math.min(2, zoom + 0.1))} className="p-1.5 hover:bg-white/10 rounded">
                  <ZoomIn className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Floor Plan */}
          <div 
            className="absolute inset-0 flex items-center justify-center pt-44 sm:pt-24 lg:p-20"
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
          >
            <div
              ref={floorPlanRef}
              className="relative shrink-0 bg-[#1c252e] border-4 border-white/20 rounded-lg shadow-2xl"
              style={{
                width: `${interior.width * 2.5 * zoom}px`,
                height: `${interior.depth * 2.5 * zoom}px`,
                backgroundImage: `
                  linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px),
                  linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px)
                `,
                backgroundSize: `${GRID_SIZE * 2.5 * zoom}px ${GRID_SIZE * 2.5 * zoom}px`,
              }}
              data-testid="floor-plan"
            >
              {/* Serving Window indicator */}
              <div 
                className="absolute top-0 left-1/2 -translate-x-1/2 bg-sky-500/30 border-2 border-sky-500 rounded-b-lg flex items-center justify-center text-sky-400 text-xs font-bold"
                style={{
                  width: `${60 * 2.5 * zoom}px`,
                  height: `${12 * 2.5 * zoom}px`,
                }}
              >
                SERVING WINDOW
              </div>
              
              {/* Rear door indicator */}
              <div 
                className="absolute bottom-0 right-4 bg-amber-500/30 border-2 border-amber-500 rounded-t-lg flex items-center justify-center text-amber-400 text-xs font-bold"
                style={{
                  width: `${30 * 2.5 * zoom}px`,
                  height: `${8 * 2.5 * zoom}px`,
                }}
              >
                DOOR
              </div>

              {/* Placed Equipment */}
              {drawOrder.map(item => {
                const equipData = equipmentById[item.equipmentId];
                if (!equipData) return null;
                
                const isSelected = selectedItem === item.id;
                const { width: displayW, depth: displayD } = getEquipmentDimensions(equipData, item.rotation);
                
                return (
                  <div
                    key={item.id}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isSelected}
                    draggable
                    onDragStart={(event) => {
                      const box = event.currentTarget.getBoundingClientRect();
                      handleDragStart(equipData, item, {
                        x: (event.clientX - box.left) * (displayW / box.width),
                        y: (event.clientY - box.top) * (displayD / box.height),
                      });
                    }}
                    onDragEnd={handleDragEnd}
                    onClick={() => { if (!suppressClickRef.current) setSelectedItem(isSelected ? null : item.id); }}
                    onKeyDown={(event) => {
                      const move = MOVES.find(({ key }) => key === event.key);
                      if (move) {
                        event.preventDefault();
                        setSelectedItem(item.id);
                        nudge(item.id, move.by);
                      } else if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        setSelectedItem(isSelected ? null : item.id);
                      }
                    }}
                    className={`absolute cursor-pointer transition-all ${equipData.overhead ? "opacity-40" : ""} ${
                      isSelected ? "ring-2 ring-[#EC5B13] z-10" : "hover:ring-2 hover:ring-white/50"
                    }`}
                    style={{
                      left: `${item.x * 2.5 * zoom}px`,
                      top: `${item.y * 2.5 * zoom}px`,
                      width: `${displayW * 2.5 * zoom}px`,
                      height: `${displayD * 2.5 * zoom}px`,
                    }}
                    title={`${equipData.name} · ${displayW}" × ${displayD}" · ${item.rotation}°`}
                    data-testid={`placed-equipment-${item.id}`}
                  >
                    <div className="relative w-full h-full bg-[#1E1E1E] border border-white/30 rounded overflow-hidden">
                      <EquipmentPlanDiagram equipment={equipData} className="w-full h-full" />
                      <span className="absolute left-0.5 right-0.5 bottom-0.5 bg-black/75 px-1 py-0.5 text-[7px] font-bold text-white text-center leading-none truncate">
                        {equipData.name}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Validation Panel */}
          {showValidation && (
            <div className="absolute bottom-4 left-4 right-4 bg-black/80 backdrop-blur-sm border border-white/20 rounded-lg p-4">
              <h3 className="text-sm font-bold mb-2 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400" />
                Planning Checks
              </h3>
              <p className="text-[10px] text-white/60 mb-2">
                Fit guidance only. This does not check gas, fire suppression, power, water or vehicle weight. Confirm final equipment, ventilation, fire, and health requirements with local authorities and licensed installers.
              </p>
              {validationIssues.length === 0 && <p className="text-xs">Nothing is missing from the basic layout checks.</p>}
              <div className="space-y-1">
                {validationIssues.map((issue, i) => (
                  <div key={i} className={`text-xs flex items-center gap-2 ${
                    issue.type === "error" ? "text-red-400" : "text-amber-400"
                  }`}>
                    {issue.type === "error" ? "❌" : "⚠️"} {issue.message}
                  </div>
                ))}
              </div>
            </div>
          )}
        </main>

        {/* Right Panel - Summary */}
        <aside className="order-3 lg:order-none w-full lg:w-[280px] shrink-0 border-l border-white/10 lg:h-[calc(100vh-73px)] overflow-y-auto custom-scrollbar smoke-bar p-5">
          {/* Space Stats */}
          <div className="mb-6">
            <h3 className="text-xs text-white/60 uppercase tracking-widest font-bold mb-3">Space Utilization</h3>
            <div className="bg-white/5 rounded-lg p-4">
              <div className="flex justify-between items-end mb-2">
                <span className="text-4xl font-black text-[#EC5B13]">{utilization}%</span>
                <span className="text-xs text-white/60">of {Math.round(totalArea / 144)} sq ft</span>
              </div>
              <div className="w-full h-2 bg-white/10 rounded-full overflow-hidden">
                <div 
                  className="h-full bg-[#EC5B13] transition-all"
                  style={{ width: `${Math.min(utilization, 100)}%` }}
                />
              </div>
            </div>
          </div>

          {/* Equipment List */}
          <div className="mb-6">
            <h3 className="text-xs text-white/60 uppercase tracking-widest font-bold mb-3">
              Equipment ({placedEquipment.length})
            </h3>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {placedEquipment.map(item => {
                const equipData = equipmentById[item.equipmentId];
                if (!equipData) return null;
                return (
                  <div 
                    key={item.id}
                    onClick={() => setSelectedItem(item.id)}
                    className={`p-2 rounded-lg cursor-pointer transition-all ${
                      selectedItem === item.id ? "bg-[#EC5B13]/20 border border-[#EC5B13]/50" : "bg-white/5 hover:bg-white/10"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm">{equipData.name}</span>
                      <span className="text-xs text-[#EC5B13]">${equipData.cost}</span>
                    </div>
                  </div>
                );
              })}
              {placedEquipment.length === 0 && (
                <p className="text-xs text-white/60 text-center py-4">
                  Tap equipment in the catalog to place it. Then drag it, or use the arrows, to move it.
                </p>
              )}
            </div>
          </div>

          {/* Total Cost */}
          <div className="mb-6">
            <h3 className="text-xs text-white/60 uppercase tracking-widest font-bold mb-3">Estimated Cost</h3>
            <div className="bg-[#EC5B13]/10 border border-[#EC5B13]/30 rounded-lg p-4">
              <p className="text-3xl font-black text-[#EC5B13]">${totalCost.toLocaleString()}</p>
              <p className="text-xs text-white/60 mt-1">Planning estimate for equipment only. Not a quote.</p>
            </div>
          </div>

          {/* Actions */}
          <div className="space-y-2">
            <button
              onClick={handleExportPDF}
              disabled={isExporting}
              className="w-full py-3 border border-white/20 rounded-lg text-sm font-medium flex items-center justify-center gap-2 hover:bg-white/5 transition-all disabled:opacity-50"
            >
              {isExporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              {isExporting ? "Exporting..." : "Export PDF"}
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default KitchenBuilder;
