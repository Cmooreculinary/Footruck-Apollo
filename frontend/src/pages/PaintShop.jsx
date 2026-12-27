import React, { useState, useEffect, useCallback } from "react";
import { useLocation, useNavigate, Link } from "react-router-dom";
import { ChevronLeft, Check, Coins, Palette, Layers, Type, Upload, Settings, RotateCcw, Save, X } from "lucide-react";
import { toast } from "sonner";
import api from "../lib/api";
import { VEHICLE_FIT } from "@/config/vehicleFit";
import VehiclePicker from "@/components/VehiclePicker";
import PageShell, { cardClass, primaryButton } from "@/components/PageShell";
import TruckPicker from "@/components/TruckPicker";
import { useWallet } from "@/hooks/useWallet";
import { useTrucks } from "@/hooks/useTrucks";
import {
  APP_IMAGES,
  PAINT_CATALOG,
  getPaintById,
  getPaintForTruck,
  getPaintCatalogPanel,
  hasPaintCatalogPanel,
  getPaintIdByHex,
} from "../config/paintCatalog";

// ============================================================================
// VEHICLE LIBRARY - 6 original chassis + 15 foodservice formats, white on black
// ============================================================================
const TRUCK_MODELS = {
  truck_01: {
    id: "truck_01",
    name: "Classic Step Van",
    description: "Street food, BBQ, comfort food",
    photo: "/trucks/truck_01.webp",
    category: "Trucks & Vans",
  },
  truck_02: {
    id: "truck_02", 
    name: "Modern Step Van",
    description: "Coffee, juice, health food, desserts",
    photo: "/trucks/truck_02.webp",
    category: "Trucks & Vans"
  },
  truck_03: {
    id: "truck_03",
    name: "Large Box Truck", 
    description: "High-volume, catering, events",
    photo: "/trucks/truck_03.webp",
    category: "Trucks & Vans"
  },
  truck_04: {
    id: "truck_04",
    name: "Compact Truck",
    description: "Urban tight spaces, lunch rush", 
    photo: "/trucks/truck_04.webp",
    category: "Trucks & Vans"
  },
  truck_05: {
    id: "truck_05",
    name: "Retro Trailer",
    description: "Premium, wine, artisan, brunch",
    photo: "/trucks/truck_05.webp",
    category: "Trailers"
  },
  truck_06: {
    id: "truck_06",
    name: "Open-Air Trailer",
    description: "Farmers markets, festivals",
    photo: "/trucks/truck_06.webp",
    category: "Trailers"
  },
  // Additional foodservice formats. These have a white base photo only —
  // no pre-rendered 30-color panel yet (see hasPaintCatalogPanel).
  concession_trailer: {
    id: "concession_trailer",
    name: "Concession Trailer",
    description: "Fairs, events, towable full kitchen",
    photo: "/trucks/formats/concession_trailer.webp",
    category: "Trailers"
  },
  euro_street_trailer: {
    id: "euro_street_trailer",
    name: "Street-Food Trailer",
    description: "Markets, crepes, coffee, festivals",
    photo: "/trucks/formats/euro_street_trailer.webp",
    category: "Trailers"
  },
  taqueria_trailer: {
    id: "taqueria_trailer",
    name: "Taqueria Trailer",
    description: "Tacos, grills, street corners",
    photo: "/trucks/formats/taqueria_trailer.webp",
    category: "Trailers"
  },
  kei_kitchen_car: {
    id: "kei_kitchen_car",
    name: "Kei Kitchen Car",
    description: "Compact menus, narrow streets",
    photo: "/trucks/formats/kei_kitchen_car.webp",
    category: "Trucks & Vans"
  },
  electric_kitchen_van: {
    id: "electric_kitchen_van",
    name: "Electric Kitchen Van",
    description: "Quiet city service, short menus",
    photo: "/trucks/formats/electric_kitchen_van.webp",
    category: "Trucks & Vans"
  },
  three_wheel_micro_truck: {
    id: "three_wheel_micro_truck",
    name: "Three-Wheel Micro Truck",
    description: "Espresso, gelato, small events",
    photo: "/trucks/formats/three_wheel_micro_truck.webp",
    category: "Carts & Trikes"
  },
  food_trike: {
    id: "food_trike",
    name: "Food Trike",
    description: "Street food, markets, tight streets",
    photo: "/trucks/formats/food_trike.webp",
    category: "Carts & Trikes"
  },
  food_cart: {
    id: "food_cart",
    name: "Mobile Food Cart",
    description: "Street food, snacks, sidewalks",
    photo: "/trucks/formats/food_cart.webp",
    category: "Carts & Trikes"
  },
  solar_ecargo_cart: {
    id: "solar_ecargo_cart",
    name: "Solar E-Cargo Cart",
    description: "Coffee, snacks, pedestrian areas",
    photo: "/trucks/formats/solar_ecargo_cart.webp",
    category: "Carts & Trikes"
  },
  open_kiosk: {
    id: "open_kiosk",
    name: "Open Kiosk",
    description: "Home-style meals, counter service",
    photo: "/trucks/formats/open_kiosk.webp",
    category: "Kiosks & Pods"
  },
  prefab_kiosk_pod: {
    id: "prefab_kiosk_pod",
    name: "Prefab Kiosk Pod",
    description: "Fixed spots, food parks, walk-up",
    photo: "/trucks/formats/prefab_kiosk_pod.webp",
    category: "Kiosks & Pods"
  },
  event_pod: {
    id: "event_pod",
    name: "Event Pod",
    description: "Hot climates, premium events",
    photo: "/trucks/formats/event_pod.webp",
    category: "Kiosks & Pods"
  },
  self_service_pod: {
    id: "self_service_pod",
    name: "Self-Service Pod",
    description: "Grab-and-go, campuses, offices",
    photo: "/trucks/formats/self_service_pod.webp",
    category: "Kiosks & Pods"
  },
  container_20ft: {
    id: "container_20ft",
    name: "20ft Container Kitchen",
    description: "Food parks, semi-permanent sites",
    photo: "/trucks/formats/container_20ft.webp",
    category: "Containers"
  },
  container_40ft: {
    id: "container_40ft",
    name: "40ft Container Hub",
    description: "Multi-window, high-volume sites",
    photo: "/trucks/formats/container_40ft.webp",
    category: "Containers"
  }
};

// ============================================================================
// WRAP PATTERNS - CSS Generated
// ============================================================================
const WRAP_PATTERNS = {
  none: { name: "No Wrap", css: null },
  stripes_h: {
    name: "Horizontal Stripes",
    css: "repeating-linear-gradient(0deg, transparent, transparent 12px, rgba(255,255,255,0.45) 12px, rgba(255,255,255,0.45) 24px)"
  },
  stripes_d: {
    name: "Diagonal Stripes",
    css: "repeating-linear-gradient(45deg, transparent, transparent 12px, rgba(255,255,255,0.45) 12px, rgba(255,255,255,0.45) 24px)"
  },
  carbon: {
    name: "Carbon Fiber",
    css: "repeating-linear-gradient(45deg, rgba(0,0,0,0.35) 0px, rgba(0,0,0,0.35) 3px, transparent 3px, transparent 6px), repeating-linear-gradient(-45deg, rgba(0,0,0,0.35) 0px, rgba(0,0,0,0.35) 3px, transparent 3px, transparent 6px)"
  },
  dots: {
    name: "Polka Dots",
    css: "radial-gradient(circle, rgba(255,255,255,0.5) 12%, transparent 12%), radial-gradient(circle, rgba(255,255,255,0.5) 12%, transparent 12%)",
    size: "30px 30px",
    position: "0 0, 15px 15px"
  },
  hex: {
    name: "Hex Grid",
    css: "repeating-linear-gradient(60deg, transparent, transparent 12px, rgba(255,255,255,0.3) 12px, rgba(255,255,255,0.3) 14px), repeating-linear-gradient(-60deg, transparent, transparent 12px, rgba(255,255,255,0.3) 12px, rgba(255,255,255,0.3) 14px)"
  },
  chevrons: {
    name: "Chevrons",
    css: "repeating-linear-gradient(135deg, transparent, transparent 20px, rgba(255,255,255,0.4) 20px, rgba(255,255,255,0.4) 40px)"
  },
  brushed: {
    name: "Brushed Metal",
    css: "repeating-linear-gradient(90deg, rgba(255,255,255,0.15) 0px, rgba(255,255,255,0.15) 1px, transparent 1px, transparent 4px)"
  },
  camo: {
    name: "Camo",
    css: "radial-gradient(ellipse at 20% 30%, rgba(74,93,35,0.6) 0%, transparent 50%), radial-gradient(ellipse at 70% 60%, rgba(85,107,47,0.6) 0%, transparent 40%), radial-gradient(ellipse at 40% 80%, rgba(107,142,35,0.5) 0%, transparent 45%)"
  }
};

// ============================================================================
// LETTERING FONTS
// ============================================================================
const LETTERING_FONTS = {
  STENCIL: { name: "Stencil", fontFamily: "'Stencil Std', 'Impact', sans-serif", fontWeight: "900" },
  GOTHIC: { name: "Gothic", fontFamily: "'Bebas Neue', 'Impact', sans-serif", fontWeight: "700" },
  SANS: { name: "Modern", fontFamily: "'DM Sans', 'Helvetica Neue', sans-serif", fontWeight: "600" },
  SCRIPT: { name: "Script", fontFamily: "'Pacifico', cursive", fontWeight: "400" },
  BLOCK: { name: "Block", fontFamily: "'Anton', 'Impact', sans-serif", fontWeight: "400" }
};

// ============================================================================
// DRAGGABLE ELEMENT — For moving text & logos on the canvas
// ============================================================================
const DraggableElement = ({ canvasRef, x, y, onDrag, children }) => {
  const [dragging, setDragging] = React.useState(false);
  const offsetRef = React.useRef({ ox: 0, oy: 0 });

  const toPercent = React.useCallback((clientX, clientY) => {
    if (!canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const px = Math.max(5, Math.min(95, ((clientX - rect.left) / rect.width) * 100));
    const py = Math.max(5, Math.min(95, ((clientY - rect.top) / rect.height) * 100));
    onDrag?.(Math.round(px), Math.round(py));
  }, [canvasRef, onDrag]);

  React.useEffect(() => {
    if (!dragging) return;
    const move = (e) => {
      e.preventDefault();
      const pt = e.touches ? e.touches[0] : e;
      toPercent(pt.clientX - offsetRef.current.ox, pt.clientY - offsetRef.current.oy);
    };
    const up = () => setDragging(false);
    window.addEventListener("mousemove", move, { passive: false });
    window.addEventListener("mouseup", up);
    window.addEventListener("touchmove", move, { passive: false });
    window.addEventListener("touchend", up);
    return () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
      window.removeEventListener("touchmove", move);
      window.removeEventListener("touchend", up);
    };
  }, [dragging, toPercent]);

  const handleDown = (e) => {
    e.stopPropagation();
    offsetRef.current = { ox: 0, oy: 0 };
    setDragging(true);
  };

  return (
    <div
      className="absolute z-30 group"
      style={{
        left: `${x}%`,
        top: `${y}%`,
        transform: "translate(-50%, -50%)",
        cursor: dragging ? "grabbing" : "grab",
      }}
      onMouseDown={handleDown}
      onTouchStart={handleDown}
      data-testid="draggable-element"
    >
      {children}
      {/* Drag indicator ring */}
      <div className={`absolute -inset-2 border-2 border-dashed rounded-lg pointer-events-none transition-opacity duration-150 ${dragging ? "border-[#EC5B13] opacity-100" : "border-white/30 opacity-0 group-hover:opacity-100"}`} />
    </div>
  );
};

// ============================================================================
// UPGRADE PREVIEW
// Upgrades are drawn over the base white photo. Paint is never faked here: the
// numbered catalog above stays the truth for color.
// ============================================================================
const TruckCanvas = ({ state, onDragText, onDragLogo }) => {
  const truckModel = TRUCK_MODELS[state.truckModel] || TRUCK_MODELS.truck_01;
  const fit = VEHICLE_FIT[truckModel.id];
  const wrapPattern = WRAP_PATTERNS[state.wrapPattern];
  const [imgLoaded, setImgLoaded] = React.useState(false);
  const [imgError, setImgError] = React.useState(false);
  const canvasRef = React.useRef(null);

  const getContrastColor = (hexColor) => {
    if (!hexColor) return "#FFFFFF";
    const r = parseInt(hexColor.slice(1, 3), 16);
    const g = parseInt(hexColor.slice(3, 5), 16);
    const b = parseInt(hexColor.slice(5, 7), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.5 ? "#000000" : "#FFFFFF";
  };

  const truckImageUrl = truckModel.photo;

  // Reset load state on image change
  React.useEffect(() => { setImgLoaded(false); setImgError(false); }, [truckImageUrl]);

  return (
    <div
      ref={canvasRef}
      className="relative w-full h-full overflow-hidden rounded-xl bg-black"
      style={{ containerType: "inline-size" }}
      data-testid="truck-canvas"
    >
      {/* Loading indicator */}
      {!imgLoaded && !imgError && (
        <div className="absolute inset-0 flex items-center justify-center z-20">
          <div className="w-8 h-8 border-2 border-[#EC5B13] border-t-transparent rounded-full animate-spin" />
        </div>
      )}
      {imgError && (
        <div className="absolute inset-0 flex items-center justify-center z-20 text-zinc-500 text-sm">
          Failed to load truck image
        </div>
      )}

      {/* Blend group — isolated so multiply stays contained */}
      <div className="absolute inset-0 bg-black" style={{ isolation: "isolate" }}>
        {/* Layer 1: Truck image (white truck on black bg) */}
        <img
          src={truckImageUrl}
          alt={truckModel.name}
          className="absolute inset-0 w-full h-full object-contain pointer-events-none"
          draggable="false"
          onLoad={() => setImgLoaded(true)}
          onError={() => setImgError(true)}
        />

        {/* Layer 2: Wrap pattern — retained for the future pre-rendered upgrade system */}
        {wrapPattern && wrapPattern.css && (
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background: wrapPattern.css,
              backgroundSize: wrapPattern.size || "20px 20px",
              backgroundPosition: wrapPattern.position || "0 0",
              opacity: state.wrapOpacity ?? 0.5,
              mixBlendMode: "overlay",
            }}
          />
        )}
        {/* Multiplied with the photo, so the stripe follows the body and its shadows. */}
        {state.racingStripeEnabled && (
          <div
            className="pointer-events-none absolute inset-x-0"
            style={{
              top: `${fit.stripe}%`,
              left: `${fit.left}%`,
              right: `${100 - fit.right}%`,
              height: { thin: "1%", medium: "2%", bold: "4%" }[state.racingStripeWidth],
              backgroundColor: state.racingStripeColor,
              mixBlendMode: "multiply",
            }}
          />
        )}
      </div>

      {state.lightsEnabled && (
        <div
          className="pointer-events-none absolute"
          style={{
            left: `${fit.left}%`, right: `${100 - fit.right}%`, top: `${fit.ground - 3}%`, height: "9%",
            background: `radial-gradient(ellipse at center, ${state.lightsColor} 0%, ${state.lightsColor}99 35%, transparent 70%)`,
            mixBlendMode: "screen",
            filter: "blur(0.6cqw)",
          }}
        />
      )}
      {state.awningEnabled && (
        <div
          className="pointer-events-none absolute"
          style={{
            left: `${fit.windowLeft - 1}%`, right: `${99 - fit.windowRight}%`, top: `${fit.windowTop - 1}%`, height: "8%",
            backgroundColor: state.awningColor,
            backgroundImage: [
              "linear-gradient(to bottom, rgba(255,255,255,0.25), rgba(0,0,0,0.35))",
              state.awningStyle === "striped" && "repeating-linear-gradient(90deg, transparent 0 2cqw, #fff 2cqw 4cqw)",
            ].filter(Boolean).join(", "),
            clipPath: "polygon(3% 0, 97% 0, 100% 100%, 0 100%)",
            ...(state.awningStyle === "scalloped" && {
              maskImage: "linear-gradient(#000 0 0), radial-gradient(circle at 50% 0, #000 1.2cqw, transparent 1.25cqw)",
              maskSize: "100% calc(100% - 1.2cqw), 2.4cqw 1.25cqw",
              maskPosition: "top, bottom left",
              maskRepeat: "no-repeat, repeat-x",
            }),
          }}
        />
      )}
      {state.signageEnabled && (
        <div
          className="absolute -translate-x-1/2 -translate-y-full"
          style={{
            left: `${(fit.left + fit.right) / 2}%`,
            top: `${fit.roof + 2}%`,
            padding: "0.8cqw 3cqw",
            borderRadius: "1cqw",
            backgroundColor: state.signageIlluminated ? "#1a1a1a" : "#333",
            border: `0.3cqw solid ${state.signageIlluminated ? state.lightsColor : "#555"}`,
            boxShadow: state.signageIlluminated ? `0 0 3cqw ${state.lightsColor}` : "0 2px 8px rgba(0,0,0,0.5)",
          }}
        >
          <span
            className="whitespace-nowrap font-bold tracking-wider"
            style={{
              fontSize: "2.6cqw",
              color: state.signageIlluminated ? state.lightsColor : "#FFF",
              textShadow: state.signageIlluminated ? `0 0 1.5cqw ${state.lightsColor}` : "none",
            }}
          >
            {state.businessName || "OPEN"}
          </span>
        </div>
      )}
      {state.logoUrl && (
        <DraggableElement
          canvasRef={canvasRef}
          x={state.logoX || 50}
          y={state.logoY || 35}
          onDrag={(x, y) => onDragLogo?.(x, y)}
        >
          <div
            style={{
              transform: `scale(${state.logoScale || 1}) rotate(${state.logoRotation || 0}deg)`,
              width: "18cqw",
              filter: "drop-shadow(2px 2px 4px rgba(0,0,0,0.5))",
            }}
          >
            <img src={state.logoUrl} alt="Logo" className="w-full object-contain" draggable="false" />
          </div>
        </DraggableElement>
      )}
      {state.businessName.trim() && (
        <DraggableElement
          canvasRef={canvasRef}
          x={state.letteringX || 50}
          y={state.letteringY || 40}
          onDrag={(x, y) => onDragText?.(x, y)}
        >
          <span
            style={{
              fontFamily: LETTERING_FONTS[state.letteringFont]?.fontFamily || LETTERING_FONTS.GOTHIC.fontFamily,
              fontWeight: LETTERING_FONTS[state.letteringFont]?.fontWeight || "700",
              fontSize: `${(state.letteringSize || 3) * 2.2}cqw`,
              color: state.letteringColor || "#FFFFFF",
              textShadow:
                state.letteringOutline === "bold"
                  ? `3px 3px 0 ${getContrastColor(state.letteringColor)}, -3px -3px 0 ${getContrastColor(state.letteringColor)}, 3px -3px 0 ${getContrastColor(state.letteringColor)}, -3px 3px 0 ${getContrastColor(state.letteringColor)}, 0 0 10px rgba(0,0,0,0.8)`
                  : state.letteringOutline === "thin"
                  ? `1px 1px 0 ${getContrastColor(state.letteringColor)}, 0 0 8px rgba(0,0,0,0.6)`
                  : "2px 2px 6px rgba(0,0,0,0.8), 0 0 20px rgba(0,0,0,0.4)",
              letterSpacing:
                state.letterSpacing === "tight" ? "-0.02em"
                : state.letterSpacing === "wide" ? "0.1em"
                : state.letterSpacing === "ultra" ? "0.2em"
                : "0.02em",
              whiteSpace: "nowrap",
              userSelect: "none",
            }}
          >
            {state.businessName}
          </span>
        </DraggableElement>
      )}
    </div>
  );
};

const PaintCatalogPanel = ({ truckModel, selectedPaintId, onSelectPaint }) => {
  const image = APP_IMAGES.paintShop.colorCatalog;
  const panel = getPaintCatalogPanel(truckModel);
  const imageWidth = (image.width / panel.width) * 100;
  const imageLeft = (panel.x / panel.width) * 100;
  const imageTop = (panel.y / panel.height) * 100;

  return (
    <div
      className="relative overflow-hidden rounded-xl bg-[#0D0D0D] ring-1 ring-white/10"
      style={{ aspectRatio: `${panel.width} / ${panel.height}` }}
      data-testid="paint-catalog-panel"
    >
      <img
        src={image.src}
        alt={image.alt}
        data-img={image.dataImg}
        className="absolute max-w-none select-none pointer-events-none"
        style={{
          width: `${imageWidth}%`,
          left: `-${imageLeft}%`,
          top: `-${imageTop}%`,
        }}
        draggable="false"
      />

      {PAINT_CATALOG.map((paint) => {
        const column = (paint.id - 1) % 6;
        const row = Math.floor((paint.id - 1) / 6);
        const isSelected = paint.id === selectedPaintId;

        return (
          <button
            key={paint.id}
            type="button"
            aria-label={`Select paint ${paint.id}, ${getPaintForTruck(paint.id, truckModel).name}`}
            aria-pressed={isSelected}
            onClick={() => onSelectPaint(paint.id)}
            className={`absolute rounded-lg transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EC5B13]
              ${isSelected
                ? "ring-2 ring-[#EC5B13] bg-[#EC5B13]/10 shadow-[0_0_18px_rgba(236,91,19,0.65)]"
                : "hover:ring-2 hover:ring-white/60 hover:bg-white/5"}`}
            style={{
              left: `${3.2 + column * 16.05}%`,
              top: `${10.3 + row * 16.65}%`,
              width: "15.8%",
              height: "15.4%",
            }}
            data-testid={`paint-catalog-option-${paint.id}`}
          />
        );
      })}
    </div>
  );
};

// ============================================================================
// CONTROL PANEL TABS
// ============================================================================
const ControlTabs = ({ activeTab, setActiveTab }) => {
  const tabs = [
    { id: "paint", icon: Palette, label: "Paint" },
    { id: "wraps", icon: Layers, label: "Wraps" },
    { id: "lettering", icon: Type, label: "Text" },
    { id: "logo", icon: Upload, label: "Logo" },
    { id: "extras", icon: Settings, label: "Extras" }
  ];
  
  return (
    <div className="flex border-b border-white/5 mb-6 overflow-x-auto scrollbar-none">
      {tabs.map(tab => (
        <button
          key={tab.id}
          onClick={() => setActiveTab(tab.id)}
          className={`flex-none min-w-[52px] py-3 px-2 flex flex-col items-center gap-1 transition-colors text-xs font-medium
            ${activeTab === tab.id
              ? "text-[#F4793B] border-b-2 border-[#EC5B13] bg-[#EC5B13]/5"
              : "text-zinc-500 hover:text-zinc-300 hover:bg-white/[0.02]"}`}
          data-testid={`tab-${tab.id}`}
        >
          <tab.icon className="w-4 h-4" />
          <span>{tab.label}</span>
        </button>
      ))}
    </div>
  );
};

// ============================================================================
// TRUCK UPGRADES
// Every upgrade can be tried for free. Keeping it costs simulated capital, and
// the server refuses to save a design that uses an upgrade the owner lacks.
// ============================================================================
const usedUpgrades = (state) => [
  state.businessName.trim() && "lettering",
  state.logoUrl && "logo",
  state.racingStripeEnabled && "stripe",
  state.awningEnabled && "awning",
  state.lightsEnabled && "underglow",
  state.signageEnabled && "sign",
  state.wrapPattern !== "none" && "wrap",
].filter(Boolean);

const UpgradeBar = ({ id, wallet, onBuy, buying }) => {
  const upgrade = wallet?.upgrades.find((item) => item.id === id);
  if (!upgrade) {
    return (
      <p className="rounded-lg bg-white/[0.04] p-3 text-xs text-zinc-400">
        Try it out. <Link to="/login" className="text-[#F4793B] underline">Sign in</Link> to buy it with your free 10,000 in simulated capital.
      </p>
    );
  }
  if (upgrade.owned) {
    return (
      <p className="flex items-center gap-1.5 text-xs font-semibold text-green-400" data-testid={`owned-${id}`}>
        <Check className="h-4 w-4" /> {upgrade.name}: yours
      </p>
    );
  }
  const short = upgrade.cost - wallet.balance;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#EC5B13]/25 bg-[#EC5B13]/[0.07] p-3">
      <p className="text-xs text-zinc-300">
        {upgrade.name}: {upgrade.cost.toLocaleString()} capital
        <span className="block text-zinc-500">{short > 0 ? `You need ${short.toLocaleString()} more.` : "Try it first, then buy it to keep it."}</span>
      </p>
      <button
        type="button" disabled={short > 0 || Boolean(buying)} onClick={() => onBuy(upgrade)} data-testid={`buy-${id}`}
        className="min-h-[44px] rounded-lg bg-[#EC5B13] px-4 text-xs font-bold text-[#0D0D0D] hover:bg-[#F2742F] disabled:opacity-40"
      >
        {buying === id ? "Buying…" : "Buy"}
      </button>
    </div>
  );
};

const Toggle = ({ label, on, onChange }) => (
  <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className="flex min-h-[44px] items-center">
    <span className={`relative block h-6 w-12 rounded-full transition-colors ${on ? "bg-[#EC5B13]" : "bg-zinc-700"}`}>
      <span className={`absolute top-1 h-4 w-4 rounded-full bg-white ${on ? "left-7" : "left-1"}`} />
    </span>
  </button>
);

const DEFAULT_TRUCK = {
  truckModel: "truck_01",
  paintId: 2,
  primaryColor: getPaintById(2).hex,
  wrapPattern: "none",
  wrapOpacity: 0.5,
  logoUrl: null,
  logoX: 50,
  logoY: 40,
  logoScale: 1,
  logoRotation: 0,
  businessName: "",
  letteringFont: "GOTHIC",
  letteringColor: "#FFFFFF",
  letteringSize: 3,
  letteringX: 50,
  letteringY: 61,
  letteringOutline: "none",
  letterSpacing: "normal",
  awningEnabled: false,
  awningColor: "#CC0000",
  awningStyle: "solid",
  lightsEnabled: false,
  lightsColor: "#FF6600",
  signageEnabled: false,
  signageIlluminated: true,
  racingStripeEnabled: false,
  racingStripeColor: "#CC0000",
  racingStripeWidth: "medium"
};

// ============================================================================
// MAIN PAINT SHOP COMPONENT
// ============================================================================
const PaintShop = () => {
  const navigate = useNavigate();
  const suggestedTruck = useLocation().state?.truckModel;
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [activeTab, setActiveTab] = useState("paint");
  const { wallet, setWallet } = useWallet();
  const truckChoice = useTrucks();
  const { truckId, ready: trucksReady } = truckChoice;
  const [buying, setBuying] = useState("");
  const [unsaved, setUnsaved] = useState(false);

  // Truck State - All customization options
  const [truckState, setTruckState] = useState(DEFAULT_TRUCK);
  
  // Update truck state helper - instant, no debounce
  const updateState = useCallback((updates) => {
    setTruckState(prev => ({ ...prev, ...updates }));
    setUnsaved(true);
  }, []);
  
  // Load saved design on mount
  useEffect(() => {
    if (!trucksReady) return undefined;
    let current = true;
    const loadDesign = async () => {
      setIsLoading(true);
      setLoadError("");
      try {
        const savedDesign = await api.getLatestTruckDesign(truckId);
        if (!current) return;
        setTruckState(DEFAULT_TRUCK);
        setUnsaved(false);
        if (savedDesign) {
          const savedPaintId = savedDesign.paint_id || getPaintIdByHex(savedDesign.primary_color);
          const savedPaint = getPaintById(savedPaintId);
          setTruckState(prev => ({
            ...prev,
            paintId: savedPaint.id,
            primaryColor: savedPaint.hex,
            businessName: savedDesign.lettering_font ? savedDesign.business_name : "",
            logoUrl: savedDesign.logo_url || null,
            truckModel: savedDesign.base_model || prev.truckModel,
            wrapPattern: savedDesign.wrap_id || "none",
            wrapOpacity: savedDesign.wrap_opacity ?? prev.wrapOpacity,
            letteringFont: savedDesign.lettering_font || prev.letteringFont,
            letteringColor: savedDesign.lettering_color || prev.letteringColor,
            letteringSize: savedDesign.lettering_size ?? prev.letteringSize,
            letteringX: savedDesign.lettering_x ?? prev.letteringX,
            letteringY: savedDesign.lettering_y ?? prev.letteringY,
            letteringOutline: savedDesign.lettering_outline || prev.letteringOutline,
            letterSpacing: savedDesign.letter_spacing || prev.letterSpacing,
            awningEnabled: !!savedDesign.awning,
            awningStyle: savedDesign.awning || prev.awningStyle,
            awningColor: savedDesign.awning_color || prev.awningColor,
            lightsEnabled: savedDesign.accessories?.includes("led_underglow") || false,
            lightsColor: savedDesign.lights_color || prev.lightsColor,
            signageEnabled: savedDesign.accessories?.includes("roof_signage") || false,
            signageIlluminated: savedDesign.signage_illuminated ?? prev.signageIlluminated,
            racingStripeEnabled: savedDesign.accessories?.includes("racing_stripe") || false,
            racingStripeColor: savedDesign.racing_stripe_color || prev.racingStripeColor,
            racingStripeWidth: savedDesign.racing_stripe_width || prev.racingStripeWidth,
            logoX: savedDesign.logo_x ?? prev.logoX,
            logoY: savedDesign.logo_y ?? prev.logoY,
            logoScale: savedDesign.logo_scale ?? prev.logoScale,
            logoRotation: savedDesign.logo_rotation ?? prev.logoRotation,
          }));
        }
      } catch (error) {
        // Signed-out visitors start from the plain truck. Anything else must load before it can be saved over.
        if (current && error.status !== 401) setLoadError(error.message);
      } finally {
        if (current) {
          // Arriving from a style idea: start on that truck, still unsaved.
          if (TRUCK_MODELS[suggestedTruck]) updateState({ truckModel: suggestedTruck });
          setIsLoading(false);
        }
      }
    };
    
    loadDesign();
    return () => { current = false; };
  }, [truckId, trucksReady, suggestedTruck, updateState, loadAttempt]);

  const buyUpgrade = async (upgrade) => {
    if (!window.confirm(`Spend ${upgrade.cost.toLocaleString()} simulated capital on ${upgrade.name}? This cannot be undone.`)) return;
    setBuying(upgrade.id);
    try {
      setWallet(await api.buyUpgrade(upgrade.id));
      toast.success(`${upgrade.name} is yours`);
    } catch (error) {
      toast.error("Not bought", { description: error.message });
    } finally {
      setBuying("");
    }
  };

  const selectedPaint = getPaintForTruck(truckState.paintId, truckState.truckModel);
  const selectPaint = (paintId) => {
    const paint = getPaintById(paintId);
    updateState({ paintId: paint.id, primaryColor: paint.hex });
  };
  
  const saveDesign = async () => {
    const used = usedUpgrades(truckState);
    const missing = (wallet?.upgrades || []).filter((item) => used.includes(item.id) && !item.owned);
    if (missing.length) {
      toast.error("Not saved yet", {
        description: `Buy these with your capital, or turn them off: ${missing.map((item) => item.name).join(", ")}.`,
        duration: 8000,
      });
      return;
    }
    const has = (id) => used.includes(id);
    setIsSaving(true);
    try {
      await api.saveTruckDesign({
        paint_id: truckState.paintId,
        primary_color: truckState.primaryColor,
        accent_color: "#2C2C2C",
        finish_type: "CATALOG",
        base_model: truckState.truckModel,
        business_name: truckState.businessName.trim(),
        lettering_font: has("lettering") ? truckState.letteringFont : null,
        lettering_color: truckState.letteringColor,
        lettering_size: truckState.letteringSize,
        lettering_outline: truckState.letteringOutline,
        letter_spacing: truckState.letterSpacing,
        lettering_x: truckState.letteringX,
        lettering_y: truckState.letteringY,
        logo_url: truckState.logoUrl,
        logo_x: truckState.logoX,
        logo_y: truckState.logoY,
        logo_scale: truckState.logoScale,
        logo_rotation: truckState.logoRotation,
        wrap_id: has("wrap") ? truckState.wrapPattern : null,
        wrap_opacity: truckState.wrapOpacity,
        awning: has("awning") ? truckState.awningStyle : null,
        awning_color: truckState.awningColor,
        lights_color: truckState.lightsColor,
        signage_illuminated: truckState.signageIlluminated,
        racing_stripe_color: truckState.racingStripeColor,
        racing_stripe_width: truckState.racingStripeWidth,
        accessories: [
          has("underglow") && "led_underglow", has("sign") && "roof_signage", has("stripe") && "racing_stripe",
        ].filter(Boolean),
      }, truckId);
      setUnsaved(false);
      toast.success("Design saved");
    } catch (error) {
      toast.error("Design not saved", { description: error.message });
    } finally {
      setIsSaving(false);
    }
  };
  
  const resetDesign = () => {
    setTruckState(DEFAULT_TRUCK);
    setUnsaved(true);
    toast.success("Design reset. Save to keep it.");
  };
  
  // Handle logo upload
  const handleLogoUpload = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        toast.error("Logo must be under 2MB");
        return;
      }
      const reader = new FileReader();
      reader.onload = (e) => {
        updateState({ logoUrl: e.target?.result });
        toast.success("Logo uploaded!");
      };
      reader.readAsDataURL(file);
    }
  };
  
  if (!isLoading && loadError) {
    return (
      <PageShell title="Paint Shop" path="/paint-shop">
        <div className={cardClass} role="alert" data-testid="design-load-error">
          <p className="font-semibold">Your saved truck design did not load, so nothing was changed.</p>
          <p className="mt-1 text-zinc-400">{loadError}</p>
          <button type="button" className={`${primaryButton} mt-4`} onClick={() => setLoadAttempt((count) => count + 1)}>Try again</button>
        </div>
        {truckChoice.trucks.length > 1 && <TruckPicker {...truckChoice} />}
      </PageShell>
    );
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-transparent flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-[#EC5B13] border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-zinc-500 font-medium">Loading Paint Shop...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-transparent" data-testid="paint-shop">
      {/* Header */}
      <header className="sticky top-0 z-50 smoke-bar border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-2">
          <button
            onClick={() => navigate("/dashboard")}
            className="flex items-center gap-2 text-zinc-500 hover:text-white transition-colors text-sm font-medium"
          >
            <ChevronLeft className="w-4 h-4" />
            <span className="sr-only sm:not-sr-only">Dashboard</span>
          </button>
          
          <h1 className="font-heading whitespace-nowrap text-xl font-bold text-white flex items-center gap-2.5">
            <div className="hidden sm:flex w-8 h-8 rounded-lg bg-[#EC5B13] items-center justify-center">
              <Palette className="w-4 h-4 text-white" />
            </div>
            Paint Shop
          </h1>
          
          <div className="flex items-center gap-3">
            <button
              onClick={resetDesign}
              className="p-2 text-zinc-500 hover:text-white transition-colors rounded-lg hover:bg-white/5"
              title="Reset Design"
              data-testid="reset-design-btn"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              onClick={saveDesign}
              disabled={isSaving}
              className="flex items-center gap-2 whitespace-nowrap px-4 sm:px-5 py-2 bg-[#EC5B13] hover:bg-[#F2742F] text-[#0D0D0D] text-sm font-semibold rounded-full transition-colors disabled:opacity-50"
              data-testid="save-design-btn"
            >
              <Save className="w-4 h-4" />
              {isSaving ? "Saving..." : "Save Design"}
            </button>
          </div>
        </div>
      </header>
      
      {(wallet?.pro || truckChoice.trucks.length > 1) && (
        <div className="max-w-7xl mx-auto px-6 pt-5"><TruckPicker {...truckChoice} hasUnsavedWork={unsaved} /></div>
      )}

      {/* Main Content - Split View */}
      <div className="max-w-7xl mx-auto p-6 grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-6">
        
        {/* Left: Truck Preview */}
        <div className="smoke rounded-2xl p-5">
          <div className="flex items-start justify-between gap-4 mb-4">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#EC5B13]">Standard Paint Catalog</p>
              <h2 className="font-heading text-lg font-semibold text-white mt-1">
                {TRUCK_MODELS[truckState.truckModel]?.name || "Classic Step Van"}
              </h2>
              <p className="text-xs text-zinc-500 mt-1">
                {activeTab !== "paint" ? "Upgrades are shown on the white base truck. Your paint choice is kept." : hasPaintCatalogPanel(truckState.truckModel)
                  ? "Compare all 30 finished renders. Select the exact truck you want."
                  : "Shown in base white. Pick your color from the palette — it saves with your design."}
              </p>
            </div>
            <div className="shrink-0 rounded-xl border border-[#EC5B13]/30 bg-[#EC5B13]/10 px-3 py-2 text-right">
              <p className="text-[9px] font-bold uppercase tracking-wider text-[#EC5B13]">Selected</p>
              <p className="text-sm font-bold text-white">#{truckState.paintId} {selectedPaint.name}</p>
            </div>
          </div>

          {activeTab !== "paint" && (
            <div className="aspect-[3/2]">
              <TruckCanvas
                state={truckState}
                onDragText={(letteringX, letteringY) => updateState({ letteringX, letteringY })}
                onDragLogo={(logoX, logoY) => updateState({ logoX, logoY })}
              />
            </div>
          )}
          {activeTab === "paint" && (hasPaintCatalogPanel(truckState.truckModel) ? (
            <PaintCatalogPanel
              truckModel={truckState.truckModel}
              selectedPaintId={truckState.paintId}
              onSelectPaint={selectPaint}
            />
          ) : (
            <div
              className="relative overflow-hidden rounded-xl bg-[#0D0D0D] ring-1 ring-white/10"
              data-testid="base-vehicle-preview"
            >
              <img
                src={TRUCK_MODELS[truckState.truckModel]?.photo}
                alt={`${TRUCK_MODELS[truckState.truckModel]?.name} in base white`}
                className="w-full aspect-[3/2] object-contain select-none pointer-events-none"
                draggable="false"
              />
              <p className="px-4 py-3 text-xs text-zinc-400 border-t border-white/10">
                Color previews for this vehicle are not available yet. The photo stays base white.
              </p>
            </div>
          ))}

          <div className="mt-5"><VehiclePicker models={TRUCK_MODELS} selectedId={truckState.truckModel} onSelect={(id) => updateState({ truckModel: id })} /></div>
        </div>
        
        {/* Right: Control Panel */}
        <div className="smoke rounded-2xl p-5">
          <ControlTabs activeTab={activeTab} setActiveTab={setActiveTab} />
          {wallet && (
            <p className="mb-4 flex items-center gap-2 text-sm text-zinc-300" data-testid="capital-balance">
              <Coins className="h-4 w-4 text-[#F4793B]" />
              {wallet.pro ? "Pro: every upgrade is included" : `${wallet.balance.toLocaleString()} simulated capital left`}
            </p>
          )}
          
          <div className="space-y-6 max-h-[600px] overflow-y-auto pr-2">
            
            {/* PAINT TAB */}
            {activeTab === "paint" && (
              <div className="space-y-5" data-testid="paint-color-section">
                <div className="rounded-xl border border-[#EC5B13]/25 bg-[#EC5B13]/[0.07] p-4">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#EC5B13]">Your paint</p>
                  <div className="mt-2 flex items-end justify-between gap-4">
                    <div>
                      <p className="text-2xl font-bold text-white">#{truckState.paintId}</p>
                      <p className="text-sm text-zinc-300">{selectedPaint.name}</p>
                    </div>
                    <div
                      className="h-12 w-12 rounded-xl border border-white/20 shadow-inner"
                      style={{ backgroundColor: selectedPaint.swatch }}
                      aria-hidden="true"
                    />
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-zinc-500">
                    Pick by number. The truck in the picture shows the color you get.
                  </p>
                </div>

                <div>
                  <div className="mb-3 flex items-center justify-between">
                    <div>
                      <p className="text-sm font-semibold text-white">30-Color Standard Pack</p>
                      <p className="text-[11px] text-zinc-500">Shades can differ a little from truck to truck.</p>
                    </div>
                    <span className="rounded-full border border-white/10 px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-zinc-500">
                      Included
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                    {PAINT_CATALOG.map(({ id }) => getPaintForTruck(id, truckState.truckModel)).map((paint) => (
                      <button
                        key={paint.id}
                        type="button"
                        onClick={() => selectPaint(paint.id)}
                        className={`rounded-xl border p-2 text-left transition-all
                          ${truckState.paintId === paint.id
                            ? "border-[#EC5B13] bg-[#EC5B13]/10 shadow-[0_0_0_1px_#EC5B13]"
                            : "border-white/10 bg-white/[0.02] hover:border-white/25"}`}
                        title={`${paint.id}. ${paint.name}`}
                        data-testid={`paint-list-option-${paint.id}`}
                      >
                        <span
                          className="block h-6 w-full rounded-md border border-black/20"
                          style={{ backgroundColor: paint.swatch }}
                        />
                        <span className="mt-1.5 block text-[10px] font-bold text-white">#{paint.id}</span>
                        <span className="block truncate text-[9px] text-zinc-500">{paint.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
            
            {/* WRAPS TAB */}
            {activeTab === "wraps" && (
              <>
                <UpgradeBar id="wrap" wallet={wallet} onBuy={buyUpgrade} buying={buying} />
                <div>
                  <label className="block text-sm text-zinc-400 mb-2">Wrap Pattern</label>
                  <div className="grid grid-cols-3 gap-2">
                    {Object.entries(WRAP_PATTERNS).map(([key, pattern]) => (
                      <button
                        key={key}
                        onClick={() => updateState({ wrapPattern: key })}
                        className={`p-3 rounded-lg border text-center transition-all
                          ${truckState.wrapPattern === key 
                            ? "border-[#EC5B13] bg-[#EC5B13]/10" 
                            : "border-white/10 hover:border-white/15"}`}
                      >
                        <div 
                          className="w-full h-8 rounded mb-2 bg-zinc-700"
                          style={{ 
                            background: pattern.css || "#374151",
                            backgroundSize: pattern.size || "auto"
                          }}
                        />
                        <span className="text-xs text-zinc-300">{pattern.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
                
                {truckState.wrapPattern !== "none" && (
                  <div>
                    <label className="block text-sm text-zinc-400 mb-2">
                      Wrap Opacity: {Math.round(truckState.wrapOpacity * 100)}%
                    </label>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={truckState.wrapOpacity}
                      onChange={(e) => updateState({ wrapOpacity: parseFloat(e.target.value) })}
                      className="w-full accent-[#EC5B13]"
                    />
                  </div>
                )}
              </>
            )}
            
            {/* LETTERING TAB */}
            {activeTab === "lettering" && (
              <>
                <UpgradeBar id="lettering" wallet={wallet} onBuy={buyUpgrade} buying={buying} />
                <div>
                  <label className="block text-sm text-zinc-400 mb-2">Business Name</label>
                  <input
                    type="text"
                    value={truckState.businessName}
                    onChange={(e) => updateState({ businessName: e.target.value.slice(0, 28) })}
                    placeholder="Enter your business name"
                    className="w-full px-4 py-3 bg-white/[0.06] border border-white/10 rounded-lg text-white focus:border-[#EC5B13] focus:outline-none"
                    maxLength={28}
                    data-testid="business-name-input"
                  />
                  <div className="flex justify-between mt-1">
                    <span className="text-xs text-zinc-500">{truckState.businessName.length}/28</span>
                    {truckState.businessName && <span className="text-xs text-[#EC5B13]">Drag text on the preview to reposition</span>}
                  </div>
                </div>
                
                <div>
                  <label className="block text-sm text-zinc-400 mb-2">Font Style</label>
                  <div className="grid grid-cols-5 gap-2">
                    {Object.entries(LETTERING_FONTS).map(([key, font]) => (
                      <button
                        key={key}
                        onClick={() => updateState({ letteringFont: key })}
                        className={`p-2 rounded-lg border text-center
                          ${truckState.letteringFont === key 
                            ? "border-[#EC5B13] bg-[#EC5B13]/10" 
                            : "border-white/10 hover:border-white/15"}`}
                      >
                        <span 
                          className="text-sm text-zinc-300"
                          style={{ fontFamily: font.fontFamily }}
                        >
                          {font.name}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
                
                <div>
                  <label className="block text-sm text-zinc-400 mb-2">Text Color</label>
                  <div className="flex flex-wrap gap-2">
                    {["#FFFFFF", "#000000", "#EC5B13", "#FFD700", "#FF0000", "#00FF00", "#0000FF", "#FF00FF"].map(hex => (
                      <button
                        key={hex}
                        onClick={() => updateState({ letteringColor: hex })}
                        className={`w-8 h-8 rounded-full border-2 transition-all
                          ${truckState.letteringColor === hex ? "border-[#EC5B13] scale-110" : "border-white/10"}`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>
                
                <div>
                  <label className="block text-sm text-zinc-400 mb-2">
                    Text Size: {["XS", "S", "M", "L", "XL"][truckState.letteringSize - 1]}
                  </label>
                  <input
                    type="range"
                    min="1"
                    max="5"
                    value={truckState.letteringSize}
                    onChange={(e) => updateState({ letteringSize: parseInt(e.target.value) })}
                    className="w-full accent-[#EC5B13]"
                  />
                </div>
                
                <div>
                  <label className="block text-sm text-zinc-400 mb-2">Text Outline</label>
                  <div className="flex gap-2">
                    {[["none", "None"], ["thin", "Thin"], ["bold", "Bold"]].map(([value, label]) => (
                      <button
                        key={value}
                        onClick={() => updateState({ letteringOutline: value })}
                        className={`flex-1 py-2 rounded-lg border text-sm
                          ${truckState.letteringOutline === value 
                            ? "border-[#EC5B13] bg-[#EC5B13]/10 text-[#F4793B]" 
                            : "border-white/10 text-zinc-400 hover:border-white/15"}`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
            
            {/* LOGO TAB */}
            {activeTab === "logo" && (
              <>
                <UpgradeBar id="logo" wallet={wallet} onBuy={buyUpgrade} buying={buying} />
                <div>
                  <label className="block text-sm text-zinc-400 mb-2">Upload Logo</label>
                  {!truckState.logoUrl ? (
                    <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-white/10 rounded-lg cursor-pointer hover:border-[#EC5B13] transition-colors">
                      <Upload className="w-8 h-8 text-zinc-500 mb-2" />
                      <span className="text-sm text-zinc-500">PNG, SVG, WebP (max 2MB)</span>
                      <input
                        type="file"
                        accept=".png,.svg,.webp"
                        onChange={handleLogoUpload}
                        className="hidden"
                      />
                    </label>
                  ) : (
                    <div className="relative">
                      <img 
                        src={truckState.logoUrl} 
                        alt="Logo preview" 
                        className="w-full h-32 object-contain bg-white/[0.06] rounded-lg"
                      />
                      <button
                        onClick={() => updateState({ logoUrl: null })}
                        className="absolute top-2 right-2 p-1 bg-red-600 rounded-full"
                      >
                        <X className="w-4 h-4 text-white" />
                      </button>
                    </div>
                  )}
                </div>
                
                {truckState.logoUrl && (
                  <>
                    <div>
                      <label className="block text-sm text-zinc-400 mb-2">
                        Scale: {truckState.logoScale.toFixed(1)}x
                      </label>
                      <input
                        type="range"
                        min="0.5"
                        max="2"
                        step="0.1"
                        value={truckState.logoScale}
                        onChange={(e) => updateState({ logoScale: parseFloat(e.target.value) })}
                        className="w-full accent-[#EC5B13]"
                      />
                    </div>
                    
                    <div>
                      <label className="block text-sm text-zinc-400 mb-2">
                        Rotation: {truckState.logoRotation}°
                      </label>
                      <input
                        type="range"
                        min="-45"
                        max="45"
                        value={truckState.logoRotation}
                        onChange={(e) => updateState({ logoRotation: parseInt(e.target.value) })}
                        className="w-full accent-[#EC5B13]"
                      />
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm text-zinc-400 mb-2">
                          Position X: {truckState.logoX}%
                        </label>
                        <input
                          type="range"
                          min="10"
                          max="90"
                          value={truckState.logoX}
                          onChange={(e) => updateState({ logoX: parseInt(e.target.value) })}
                          className="w-full accent-[#EC5B13]"
                        />
                      </div>
                      <div>
                        <label className="block text-sm text-zinc-400 mb-2">
                          Position Y: {truckState.logoY}%
                        </label>
                        <input
                          type="range"
                          min="10"
                          max="90"
                          value={truckState.logoY}
                          onChange={(e) => updateState({ logoY: parseInt(e.target.value) })}
                          className="w-full accent-[#EC5B13]"
                        />
                      </div>
                    </div>
                  </>
                )}
              </>
            )}
            
            {/* EXTRAS TAB */}
            {activeTab === "extras" && (
              <>
                {/* Awning */}
                <div className="p-4 bg-white/[0.04] rounded-lg">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-sm text-zinc-300">Awning / Canopy</span>
                    <Toggle label="Awning" on={truckState.awningEnabled} onChange={(awningEnabled) => updateState({ awningEnabled })} />
                  </div>
                  <UpgradeBar id="awning" wallet={wallet} onBuy={buyUpgrade} buying={buying} />
                  {truckState.awningEnabled && (
                    <div className="space-y-3 pt-3 border-t border-white/10">
                      <div className="flex gap-2">
                        {["solid", "striped", "scalloped"].map(style => (
                          <button
                            key={style}
                            onClick={() => updateState({ awningStyle: style })}
                            className={`flex-1 py-1 text-xs rounded border
                              ${truckState.awningStyle === style ? "border-[#EC5B13] text-[#EC5B13]" : "border-white/10 text-zinc-400"}`}
                          >
                            {style.charAt(0).toUpperCase() + style.slice(1)}
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-zinc-500">Color:</span>
                        <input
                          type="color"
                          value={truckState.awningColor}
                          onChange={(e) => updateState({ awningColor: e.target.value })}
                          className="w-8 h-8 rounded cursor-pointer"
                        />
                      </div>
                    </div>
                  )}
                </div>
                
                {/* LED Lights */}
                <div className="p-4 bg-white/[0.04] rounded-lg">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-sm text-zinc-300">LED Underglow</span>
                    <Toggle label="LED underglow" on={truckState.lightsEnabled} onChange={(lightsEnabled) => updateState({ lightsEnabled })} />
                  </div>
                  <UpgradeBar id="underglow" wallet={wallet} onBuy={buyUpgrade} buying={buying} />
                  {truckState.lightsEnabled && (
                    <div className="flex items-center gap-2 pt-3 border-t border-white/10">
                      <span className="text-xs text-zinc-500">Color:</span>
                      <input
                        type="color"
                        value={truckState.lightsColor}
                        onChange={(e) => updateState({ lightsColor: e.target.value })}
                        className="w-8 h-8 rounded cursor-pointer"
                      />
                    </div>
                  )}
                </div>
                
                {/* Roof Signage */}
                <div className="p-4 bg-white/[0.04] rounded-lg">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-sm text-zinc-300">Roof Signage</span>
                    <Toggle label="Roof sign" on={truckState.signageEnabled} onChange={(signageEnabled) => updateState({ signageEnabled })} />
                  </div>
                  <UpgradeBar id="sign" wallet={wallet} onBuy={buyUpgrade} buying={buying} />
                  {truckState.signageEnabled && (
                    <div className="flex items-center gap-4 pt-3 border-t border-white/10">
                      <label className="flex items-center gap-2 text-xs text-zinc-400">
                        <input
                          type="checkbox"
                          checked={truckState.signageIlluminated}
                          onChange={(e) => updateState({ signageIlluminated: e.target.checked })}
                          className="accent-[#EC5B13]"
                        />
                        Illuminated
                      </label>
                    </div>
                  )}
                </div>
                
                {/* Racing Stripe */}
                <div className="p-4 bg-white/[0.04] rounded-lg">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-sm text-zinc-300">Racing Stripe</span>
                    <Toggle label="Racing stripe" on={truckState.racingStripeEnabled} onChange={(racingStripeEnabled) => updateState({ racingStripeEnabled })} />
                  </div>
                  <UpgradeBar id="stripe" wallet={wallet} onBuy={buyUpgrade} buying={buying} />
                  {truckState.racingStripeEnabled && (
                    <div className="space-y-3 pt-3 border-t border-white/10">
                      <div className="flex gap-2">
                        {["thin", "medium", "bold"].map(width => (
                          <button
                            key={width}
                            onClick={() => updateState({ racingStripeWidth: width })}
                            className={`flex-1 py-1 text-xs rounded border
                              ${truckState.racingStripeWidth === width ? "border-[#EC5B13] text-[#EC5B13]" : "border-white/10 text-zinc-400"}`}
                          >
                            {width.charAt(0).toUpperCase() + width.slice(1)}
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-zinc-500">Color:</span>
                        <input
                          type="color"
                          value={truckState.racingStripeColor}
                          onChange={(e) => updateState({ racingStripeColor: e.target.value })}
                          className="w-8 h-8 rounded cursor-pointer"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
            
          </div>
        </div>
        
      </div>

      <div className="max-w-7xl mx-auto px-6 pb-28">
        <Link to="/truck-showroom" className="text-sm font-semibold text-[#F4793B] underline">Need a starting point? Browse 30 style ideas</Link>
      </div>

      {/* Sticky Save Bar */}
      {truckState.truckModel && truckState.primaryColor && (
        <div className="smoke-bar fixed bottom-[calc(4rem+env(safe-area-inset-bottom))] left-0 right-0 z-30 border-t border-[#EC5B13]/40 px-4 py-2 sm:px-6 lg:bottom-0 lg:py-3">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={TRUCK_MODELS[truckState.truckModel]?.photo}
                alt=""
                className="h-10 w-16 object-contain shrink-0"
              />
              <div className="min-w-0">
                <p className="text-xs font-bold text-white leading-tight truncate">
                  {TRUCK_MODELS[truckState.truckModel]?.name}
                </p>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span
                    className="w-3 h-3 rounded-full border border-white/20 shrink-0"
                    style={{ backgroundColor: selectedPaint.swatch }}
                  />
                  <span className="text-[10px] font-mono text-zinc-500 truncate">
                    #{truckState.paintId} · {selectedPaint.name}
                  </span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={saveDesign}
                disabled={isSaving}
                className="flex items-center gap-2 px-4 py-2 bg-[#EC5B13] text-[#0D0D0D] rounded-xl text-xs font-bold hover:bg-[#F2742F] transition-colors disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                {isSaving ? "Saving…" : unsaved ? "Save Design" : "Saved"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PaintShop;
