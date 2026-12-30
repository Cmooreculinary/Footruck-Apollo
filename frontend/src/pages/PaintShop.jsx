import React, { useState, useEffect, useCallback } from "react";
import { useLocation, useNavigate, Link } from "react-router-dom";
import { Check, Coins, Palette, Layers, Type, Upload, Settings, RotateCcw, Save, Truck, Trash2, Maximize2 } from "lucide-react";
import { toast } from "sonner";
import api from "../lib/api";
import { VEHICLE_FIT } from "@/config/vehicleFit";
import {
  CLOSED_WINDOWS, LOGO_MAX_SCALE, LOGO_WIDTH, closedPaintLayerFor, closedPhotoFor, fillSide, openingMask,
} from "@/config/closedWindows";
import { VEHICLES, vehicleById } from "@/config/vehicles";
import VehiclePicker from "@/components/VehiclePicker";
import PaintedVehicle from "@/components/PaintedVehicle";
import PageShell, { SiteFooter, cardClass, fieldClass, primaryButton, secondaryButton } from "@/components/PageShell";
import AppHeader from "@/components/AppHeader";
import SEO from "@/components/SEO";
import TruckPicker from "@/components/TruckPicker";
import Dialog from "@/components/Dialog";
import SaveStatus from "@/components/SaveStatus";
import useSavedWork from "@/hooks/useSavedWork";
import { LOGO_ACCEPT, prepareLogo } from "@/lib/logoImage";
import { undoToast } from "@/lib/undoToast";
import usePinnedTop from "@/hooks/usePinnedTop";
import { useWallet } from "@/hooks/useWallet";
import { useTrucks } from "@/hooks/useTrucks";
import {
  PAINT_CATALOG,
  getPaintById,
  getPaintIdByHex,
  paintLayerFor,
  paintMask,
} from "../config/paintCatalog";

const PICKER_MODELS = Object.fromEntries(
  VEHICLES.map((model) => [model.id, { ...model, paintLayer: paintLayerFor(model.id) }]),
);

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
const LETTER_COLORS = [["#FFFFFF", "White"], ["#000000", "Black"], ["#EC5B13", "Orange"], ["#FFD700", "Gold"], ["#FF0000", "Red"], ["#00FF00", "Green"], ["#0000FF", "Blue"], ["#FF00FF", "Pink"]];

// Only movable while its own controls are open. Otherwise a swipe that starts on a big logo would move it.
const DraggableElement = ({ canvasRef, x, y, onDrag, movable, children }) => {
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
      className={`absolute z-30 group ${movable ? "pointer-events-auto" : ""}`}
      style={{
        left: `${x}%`,
        top: `${y}%`,
        transform: "translate(-50%, -50%)",
        cursor: dragging ? "grabbing" : "grab",
        touchAction: "none",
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

// One hundredth of the picture's width, in pixels, so everything on it grows and shrinks with it.
// (Browsers have a unit for this, but iPhones only since iOS 16.)
const usePictureUnit = (ref) => {
  const [unit, setUnit] = React.useState(0);
  React.useLayoutEffect(() => {
    const picture = ref.current;
    const measure = () => setUnit(picture.clientWidth / 100);
    measure();
    const watcher = new ResizeObserver(measure);
    watcher.observe(picture);
    return () => watcher.disconnect();
  }, [ref]);
  return unit;
};

const contrastTo = (hexColor) => {
  if (!hexColor) return "#FFFFFF";
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hexColor.slice(at, at + 2), 16));
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.5 ? "#000000" : "#FFFFFF";
};
const LETTER_SPACING = { tight: "-0.02em", wide: "0.1em", ultra: "0.2em" };

/** The name on the side. A long one is made smaller, so it never runs past the ends of the vehicle. */
const SideName = ({ state, unit, room }) => {
  const box = React.useRef(null);
  const [shrink, setShrink] = React.useState(1);
  const applied = React.useRef(1);
  applied.current = shrink;
  const font = LETTERING_FONTS[state.letteringFont] || LETTERING_FONTS.GOTHIC;
  const weight = font.fontWeight || "700";
  const edge = contrastTo(state.letteringColor);
  const spacing = LETTER_SPACING[state.letterSpacing] || "0.02em";

  React.useLayoutEffect(() => {
    let current = true;
    const measure = () => {
      if (!current || !box.current || !room) return;
      const full = box.current.offsetWidth / applied.current;
      setShrink(full > room ? room / full : 1);
    };
    measure();
    // Its letters may still be on their way.
    document.fonts?.load(`${weight} 20px ${font.fontFamily}`, state.businessName).then(measure, () => {});
    return () => { current = false; };
  }, [state.businessName, state.letteringSize, font.fontFamily, weight, spacing, room]);

  return (
    <span
      ref={box}
      className="block"
      style={{
        fontFamily: font.fontFamily,
        fontWeight: weight,
        fontSize: `${(state.letteringSize || 3) * 2.2 * unit * shrink}px`,
        color: state.letteringColor || "#FFFFFF",
        textShadow: state.letteringOutline === "bold"
          ? `3px 3px 0 ${edge}, -3px -3px 0 ${edge}, 3px -3px 0 ${edge}, -3px 3px 0 ${edge}, 0 0 10px rgba(0,0,0,0.8)`
          : state.letteringOutline === "thin"
            ? `1px 1px 0 ${edge}, 0 0 8px rgba(0,0,0,0.6)`
            : "2px 2px 6px rgba(0,0,0,0.8), 0 0 20px rgba(0,0,0,0.4)",
        letterSpacing: spacing,
        whiteSpace: "nowrap",
        userSelect: "none",
      }}
      data-testid="side-name"
    >
      {state.businessName}
    </span>
  );
};

/** The photo in the chosen paint, with the wrap and stripe on the bodywork. */
const VehicleBody = ({ state, fit, photo, layer, alt, onLoad, onError }) => {
  const wrapPattern = WRAP_PATTERNS[state.wrapPattern];
  return (
    // Isolated, so multiply stays contained.
    <div className="absolute inset-0 bg-black" style={{ isolation: "isolate" }}>
      <PaintedVehicle
        photo={photo}
        layer={layer}
        hex={getPaintById(state.paintId).hex}
        alt={alt}
        className="pointer-events-none h-full w-full"
        onLoad={onLoad}
        onError={onError}
      />
      {wrapPattern?.css && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: wrapPattern.css,
            backgroundSize: wrapPattern.size || "20px 20px",
            backgroundPosition: wrapPattern.position || "0 0",
            opacity: state.wrapOpacity ?? 0.5,
            mixBlendMode: "overlay",
            ...paintMask(layer),
          }}
        />
      )}
      {/* Multiplied with the picture, so the stripe follows the body and its shadows. */}
      {state.racingStripeEnabled && (
        <div className="pointer-events-none absolute inset-0" style={{ mixBlendMode: "multiply", ...paintMask(layer) }}>
          <div
            className="absolute"
            style={{
              top: `${fit.stripe}%`,
              left: `${fit.left}%`,
              right: `${100 - fit.right}%`,
              height: { thin: "1%", medium: "2%", bold: "4%" }[state.racingStripeWidth],
              backgroundColor: state.racingStripeColor,
            }}
          />
        </div>
      )}
    </div>
  );
};

/** A sideways swipe on the picture. Dragging a name or logo is not a swipe. */
const useSwipe = (onSwipe) => {
  const start = React.useRef(null);
  return {
    onPointerDown: (event) => {
      start.current = event.isPrimary && !event.target.closest("[data-testid=draggable-element], button")
        ? { x: event.clientX, y: event.clientY } : null;
      // So a swipe that ends past the edge of the picture still counts.
      if (start.current) event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerUp: (event) => {
      if (!start.current) return;
      const [across, down] = [event.clientX - start.current.x, event.clientY - start.current.y];
      start.current = null;
      if (Math.abs(across) > 40 && Math.abs(across) > 2 * Math.abs(down)) onSwipe();
    },
    onPointerCancel: () => { start.current = null; },
  };
};

const windowWords = (vehicleId) => (CLOSED_WINDOWS[vehicleId]?.shutters ? ["Shutters up", "Shutters down"] : ["Window open", "Window closed"]);

// ============================================================================
// VEHICLE PICTURE
// The photo in the chosen paint, with upgrades drawn over it.
// ============================================================================
const TruckCanvas = ({ state, closed: wantClosed, onClosed, moving, onDragText, onDragLogo }) => {
  const truckModel = vehicleById[state.truckModel] || vehicleById.truck_01;
  const fit = VEHICLE_FIT[truckModel.id];
  const paint = getPaintById(state.paintId);
  const view = CLOSED_WINDOWS[truckModel.id];
  const canClose = Boolean(view);
  const closed = canClose && wantClosed;
  const swipe = useSwipe(() => canClose && onClosed(!closed));
  // Remembered by address, so switching vehicles shows the spinner again without a reset.
  const [loadedSrc, setLoadedSrc] = React.useState("");
  const [failedSrc, setFailedSrc] = React.useState("");
  const canvasRef = React.useRef(null);
  const unit = usePictureUnit(canvasRef);
  const size = (hundredths) => `${hundredths * unit}px`;

  const imgLoaded = loadedSrc === truckModel.photo;
  const imgError = failedSrc === truckModel.photo;

  return (
    <div
      ref={canvasRef}
      className="relative w-full h-full select-none overflow-hidden rounded-xl bg-black"
      style={{ touchAction: "pan-y pinch-zoom" }}
      {...swipe}
      data-testid="truck-canvas"
    >
      {/* Loading indicator */}
      {!imgLoaded && !imgError && (
        <div className="absolute inset-0 flex items-center justify-center z-20">
          <div className="w-8 h-8 border-2 border-[#EC5B13] border-t-transparent rounded-full animate-spin" />
        </div>
      )}
      {imgError && (
        <div className="absolute inset-0 flex items-center justify-center z-20 text-zinc-400 text-sm">
          The vehicle photo did not load
        </div>
      )}

      <VehicleBody
        key={truckModel.id}
        state={state} fit={fit} photo={truckModel.photo} layer={paintLayerFor(truckModel.id)} alt={closed ? "" : truckModel.name}
        onLoad={() => setLoadedSrc(truckModel.photo)}
        onError={() => setFailedSrc(truckModel.photo)}
      />
      {/* Fetched once the first picture is there, so closing the window is instant. */}
      {canClose && (imgLoaded || closed) && (
        <div className={`absolute inset-0 motion-safe:transition-opacity motion-safe:duration-300 ${closed ? "opacity-100" : "pointer-events-none opacity-0"}`} aria-hidden={!closed} data-testid="closed-view">
          <VehicleBody
            key={truckModel.id}
            state={state} fit={fit} photo={closedPhotoFor(truckModel.id)} layer={closedPaintLayerFor(truckModel.id)} alt={`${truckModel.name}, closed`}
          />
        </div>
      )}

      {/* Vehicle name and paint, under anything the owner can drag */}
      <div className="pointer-events-none absolute inset-x-2 top-2 z-10 flex items-start justify-between gap-2 text-xs font-semibold text-white">
        <h2 className="min-w-0 truncate rounded-md bg-black/70 px-2 py-1 text-sm font-normal leading-4 tracking-wide">{truckModel.name}</h2>
        <p className="flex shrink-0 items-center gap-1.5 rounded-md bg-black/70 px-2 py-1" data-testid="paint-chip">
          <span className="h-3 w-3 rounded-full border border-white/40" style={{ backgroundColor: paint.hex }} aria-hidden="true" />
          #{paint.id} {paint.name}
        </p>
      </div>

      {state.lightsEnabled && (
        <div
          className="pointer-events-none absolute"
          style={{
            left: `${fit.left}%`, right: `${100 - fit.right}%`, top: `${fit.ground - 3}%`, height: "9%",
            background: `radial-gradient(ellipse at center, ${state.lightsColor} 0%, ${state.lightsColor}99 35%, transparent 70%)`,
            mixBlendMode: "screen",
            filter: `blur(${size(0.6)})`,
          }}
        />
      )}
      {/* The awning is folded away while the window is closed. */}
      {state.awningEnabled && !closed && (
        <div
          className="pointer-events-none absolute"
          style={{
            left: `${fit.windowLeft - 1}%`, right: `${99 - fit.windowRight}%`, top: `${fit.windowTop - 1}%`, height: "8%",
            backgroundColor: state.awningColor,
            backgroundImage: [
              "linear-gradient(to bottom, rgba(255,255,255,0.25), rgba(0,0,0,0.35))",
              state.awningStyle === "striped" && `repeating-linear-gradient(90deg, transparent 0 ${size(2)}, #fff ${size(2)} ${size(4)})`,
            ].filter(Boolean).join(", "),
            clipPath: "polygon(3% 0, 97% 0, 100% 100%, 0 100%)",
            ...(state.awningStyle === "scalloped" && {
              maskImage: `linear-gradient(#000 0 0), radial-gradient(circle at 50% 0, #000 ${size(1.2)}, transparent ${size(1.25)})`,
              maskSize: `100% calc(100% - ${size(1.2)}), ${size(2.4)} ${size(1.25)}`,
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
            padding: `${size(0.8)} ${size(3)}`,
            borderRadius: size(1),
            backgroundColor: state.signageIlluminated ? "#1a1a1a" : "#333",
            border: `${size(0.3)} solid ${state.signageIlluminated ? state.lightsColor : "#555"}`,
            boxShadow: state.signageIlluminated ? `0 0 ${size(3)} ${state.lightsColor}` : "0 2px 8px rgba(0,0,0,0.5)",
          }}
        >
          <span
            className="whitespace-nowrap font-bold tracking-wider"
            style={{
              fontSize: size(2.6),
              color: state.signageIlluminated ? state.lightsColor : "#FFF",
              textShadow: state.signageIlluminated ? `0 0 ${size(1.5)} ${state.lightsColor}` : "none",
            }}
          >
            {state.businessName || "OPEN"}
          </span>
        </div>
      )}
      {/* With the window open, the part of a name or logo that is on the hatch is not there to see. */}
      <div className="pointer-events-none absolute inset-0 z-30" style={view && !closed ? openingMask(view.openings) : undefined} data-testid="on-the-side">
        {state.logoUrl && (
          <DraggableElement
            canvasRef={canvasRef}
            x={state.logoX || 50}
            y={state.logoY || 35}
            movable={moving === "logo"}
            onDrag={(x, y) => onDragLogo?.(x, y)}
          >
            <div
              style={{
                transform: `scale(${state.logoScale || 1}) rotate(${state.logoRotation || 0}deg)`,
                width: size(LOGO_WIDTH),
                filter: "drop-shadow(2px 2px 4px rgba(0,0,0,0.5))",
              }}
            >
              <img src={state.logoUrl} alt="Logo" className="w-full object-contain" draggable="false" />
            </div>
          </DraggableElement>
        )}
        {state.sideName && state.businessName.trim() && (
          <DraggableElement
            canvasRef={canvasRef}
            x={state.letteringX || 50}
            y={state.letteringY || 40}
            movable={moving === "lettering"}
            onDrag={(x, y) => onDragText?.(x, y)}
          >
            <SideName state={state} unit={unit} room={(fit.right - fit.left) * unit * 0.96} />
          </DraggableElement>
        )}
      </div>
      {canClose && (
        <div role="group" aria-label={view.shutters ? "Shutters" : "Serving window"} className="absolute bottom-2 left-1/2 z-40 flex -translate-x-1/2 rounded-full bg-black/80 p-1" data-testid="window-switch">
          {windowWords(truckModel.id).map((label, index) => (
            <button
              key={label} type="button" aria-pressed={closed === Boolean(index)} onClick={() => onClosed(Boolean(index))}
              className={`min-h-[36px] whitespace-nowrap rounded-full px-3 text-xs font-semibold ${closed === Boolean(index) ? "bg-[#EC5B13] text-[#0D0D0D]" : "text-zinc-200"}`}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

// ============================================================================
// CONTROL PANEL TABS
// ============================================================================
// On phones the bar sticks just under the picture: header 64px, picture bar 1rem of padding plus the 3:2 box.
const TABS_TOP = "calc(79px + min((100vw - 1.5rem) * 2 / 3, 32vh))";

const ControlTabs = ({ activeTab, setActiveTab, barRef }) => {
  const tabs = [
    { id: "model", icon: Truck, label: "Model" },
    { id: "paint", icon: Palette, label: "Paint" },
    { id: "wraps", icon: Layers, label: "Wraps" },
    { id: "lettering", icon: Type, label: "Text" },
    { id: "logo", icon: Upload, label: "Logo" },
    { id: "extras", icon: Settings, label: "Extras" }
  ];
  
  return (
    <div
      ref={barRef}
      data-pins
      className="smoke-bar sticky z-30 -mx-3 mb-4 flex sideways:!top-16 overflow-x-auto border-b border-white/5 px-3 scrollbar-none sm:-mx-5 sm:px-5 lg:static lg:mx-0 lg:bg-transparent lg:px-0 lg:backdrop-filter-none"
      style={{ top: TABS_TOP }}
    >
      {tabs.map(tab => (
        <button
          key={tab.id}
          onClick={() => setActiveTab(tab.id)}
          aria-pressed={activeTab === tab.id}
          className={`flex-1 min-w-[44px] py-3 px-1 flex flex-col items-center gap-1 transition-colors text-xs font-medium
            ${activeTab === tab.id
              ? "text-[#F4793B] border-b-2 border-[#EC5B13] bg-[#EC5B13]/5"
              : "text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.02]"}`}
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
// Every upgrade can be tried for free. Keeping it costs practice money, and
// the server refuses to save a design that uses an upgrade the owner lacks.
// ============================================================================
const usedUpgrades = (state) => [
  state.sideName && state.businessName.trim() && "lettering",
  state.logoUrl && "logo",
  state.racingStripeEnabled && "stripe",
  state.awningEnabled && "awning",
  state.lightsEnabled && "underglow",
  state.signageEnabled && "sign",
  state.wrapPattern !== "none" && "wrap",
].filter(Boolean);

// What each one needs, said before it is bought.
const NEEDS = {
  wrap: "Pick a pattern. It covers the bodywork.",
  lettering: "Paints your business name on the side. You type the name here.",
  logo: "You need your own picture: JPG, PNG, WebP or SVG.",
  stripe: "Needs nothing else.",
  awning: "Needs nothing else.",
  underglow: "Needs nothing else.",
  sign: "Your name on the sign is included, so you do not need Truck lettering for it. With no name it says OPEN.",
};

const money = (value) => value.toLocaleString("en-US");

const UpgradeBar = ({ id, wallet, onBuy, buying }) => {
  const upgrade = wallet?.upgrades.find((item) => item.id === id);
  if (!upgrade) return <p className="text-sm text-zinc-400">{NEEDS[id]}</p>;
  if (upgrade.owned) {
    return (
      <p className="flex items-center gap-1.5 text-sm font-semibold text-green-400" data-testid={`owned-${id}`}>
        <Check className="h-4 w-4 shrink-0" aria-hidden="true" /> {upgrade.name}: yours
      </p>
    );
  }
  const short = upgrade.cost - wallet.balance;
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-[#EC5B13]/25 bg-[#EC5B13]/[0.07] p-3">
      <p className="min-w-0 text-sm text-zinc-200">
        {upgrade.name}: <span className="font-mono">{money(upgrade.cost)}</span>
        <span className="mt-1 block text-xs text-zinc-300">{NEEDS[id]}</span>
        <span className="mt-1 block text-xs text-zinc-400">{short > 0 ? `You need ${money(short)} more.` : "Try it for free. Buy it to save it."}</span>
      </p>
      <button
        type="button" disabled={short > 0 || Boolean(buying)} onClick={() => onBuy(upgrade)} data-testid={`buy-${id}`}
        aria-label={`Buy ${upgrade.name}`}
        className="min-h-[44px] shrink-0 rounded-lg bg-[#EC5B13] px-4 text-sm font-bold text-[#0D0D0D] hover:bg-[#F2742F] disabled:opacity-40"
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

const Extra = ({ title, switchLabel = title, on, onChange, upgrade, children }) => (
  <div className="space-y-3 rounded-lg bg-white/[0.04] p-4">
    <div className="flex items-center justify-between gap-2">
      <h3 className="text-sm font-semibold text-zinc-200">{title}</h3>
      <Toggle label={switchLabel} on={on} onChange={onChange} />
    </div>
    <UpgradeBar {...upgrade} />
    {on && children && <div className="space-y-3 border-t border-white/10 pt-3">{children}</div>}
  </div>
);

const Choices = ({ label, options, value, onChange }) => (
  <div role="group" aria-label={label} className="flex gap-2">
    {options.map(([key, name]) => (
      <button
        key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}
        className={`min-h-[44px] flex-1 rounded-lg border text-sm ${value === key ? "border-[#EC5B13] bg-[#EC5B13]/10 text-[#F4793B]" : "border-white/10 text-zinc-300"}`}
      >
        {name}
      </button>
    ))}
  </div>
);

const ColorField = ({ label, value, onChange }) => (
  <label className="flex items-center gap-3 text-sm text-zinc-300">
    {label}
    <input type="color" value={value} onChange={(event) => onChange(event.target.value)} className="h-11 w-14 cursor-pointer rounded" />
  </label>
);

const NameField = ({ id, label, value, onChange, testId }) => (
  <div>
    <label htmlFor={id} className="mb-2 block text-sm text-zinc-300">{label}</label>
    <input
      id={id} type="text" value={value} maxLength={28} autoComplete="off" data-testid={testId}
      onChange={(event) => onChange(event.target.value.slice(0, 28))}
      placeholder="Your business name" className={fieldClass}
    />
    <span className="mt-1 block text-xs text-zinc-400">{value.length}/28</span>
  </div>
);

const Slider = ({ label, ...input }) => (
  <label className="block text-sm text-zinc-300">
    {label}
    <input type="range" className="mt-1 min-h-[44px] w-full accent-[#EC5B13]" {...input} />
  </label>
);

// A saved design as the screen holds it.
const fromSaved = (design) => {
  const paint = getPaintById(design.paint_id || getPaintIdByHex(design.primary_color));
  const prev = DEFAULT_TRUCK;
  return {
    ...prev,
    paintId: paint.id,
    primaryColor: paint.hex,
    businessName: design.business_name || "",
    sideName: Boolean(design.lettering_font),
    logoUrl: design.logo_url || null,
    truckModel: design.base_model || prev.truckModel,
    wrapPattern: design.wrap_id || "none",
    wrapOpacity: design.wrap_opacity ?? prev.wrapOpacity,
    letteringFont: design.lettering_font || prev.letteringFont,
    letteringColor: design.lettering_color || prev.letteringColor,
    letteringSize: design.lettering_size ?? prev.letteringSize,
    letteringX: design.lettering_x ?? prev.letteringX,
    letteringY: design.lettering_y ?? prev.letteringY,
    letteringOutline: design.lettering_outline || prev.letteringOutline,
    letterSpacing: design.letter_spacing || prev.letterSpacing,
    awningEnabled: Boolean(design.awning),
    awningStyle: design.awning || prev.awningStyle,
    awningColor: design.awning_color || prev.awningColor,
    lightsEnabled: design.accessories?.includes("led_underglow") || false,
    lightsColor: design.lights_color || prev.lightsColor,
    signageEnabled: design.accessories?.includes("roof_signage") || false,
    signageIlluminated: design.signage_illuminated ?? prev.signageIlluminated,
    racingStripeEnabled: design.accessories?.includes("racing_stripe") || false,
    racingStripeColor: design.racing_stripe_color || prev.racingStripeColor,
    racingStripeWidth: design.racing_stripe_width || prev.racingStripeWidth,
    logoX: design.logo_x ?? prev.logoX,
    logoY: design.logo_y ?? prev.logoY,
    logoScale: design.logo_scale ?? prev.logoScale,
    logoRotation: design.logo_rotation ?? prev.logoRotation,
  };
};

const toSaved = (state) => {
  const used = usedUpgrades(state);
  const has = (id) => used.includes(id);
  return {
    paint_id: state.paintId,
    primary_color: state.primaryColor,
    accent_color: "#2C2C2C",
    finish_type: "CATALOG",
    base_model: state.truckModel,
    business_name: state.businessName.trim(),
    lettering_font: has("lettering") ? state.letteringFont : null,
    lettering_color: state.letteringColor,
    lettering_size: state.letteringSize,
    lettering_outline: state.letteringOutline,
    letter_spacing: state.letterSpacing,
    lettering_x: state.letteringX,
    lettering_y: state.letteringY,
    logo_url: state.logoUrl,
    logo_x: state.logoX,
    logo_y: state.logoY,
    logo_scale: state.logoScale,
    logo_rotation: state.logoRotation,
    wrap_id: has("wrap") ? state.wrapPattern : null,
    wrap_opacity: state.wrapOpacity,
    awning: has("awning") ? state.awningStyle : null,
    awning_color: state.awningColor,
    lights_color: state.lightsColor,
    signage_illuminated: state.signageIlluminated,
    racing_stripe_color: state.racingStripeColor,
    racing_stripe_width: state.racingStripeWidth,
    accessories: [
      has("underglow") && "led_underglow", has("sign") && "roof_signage", has("stripe") && "racing_stripe",
    ].filter(Boolean),
  };
};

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
  sideName: false,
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
  // A vehicle and color picked on the Style Ideas screen. Used once, so a reload shows the design again.
  const location = useLocation();
  const styleIdea = React.useRef(location.state);
  const [activeTab, setActiveTab] = useState("model");
  const stageRef = React.useRef(null);
  const tabsRef = React.useRef(null);
  const panelRef = React.useRef(null);
  const { wallet, setWallet, reload: reloadWallet, error: walletError } = useWallet();
  const truckChoice = useTrucks();
  const { truckId, ready: trucksReady } = truckChoice;
  const [buying, setBuying] = useState("");
  const [offer, setOffer] = useState(null);
  const [ideaName, setIdeaName] = useState("");
  const [readingLogo, setReadingLogo] = useState(false);
  // Only how the picture is shown. It is not part of the design, so it is never "unsaved".
  const [windowClosed, setWindowClosed] = useState(false);

  const work = useSavedWork({
    key: `paint:${trucksReady ? truckId || "first" : "waiting"}`,
    load: () => (trucksReady ? api.getLatestTruckDesign(truckId) : new Promise(() => {})),
    fromSaved,
    initial: DEFAULT_TRUCK,
    save: async (state, _options, { base }) => {
      const missing = (wallet?.upgrades || []).filter((item) => usedUpgrades(state).includes(item.id) && !item.owned);
      if (missing.length) {
        toast.error("Not saved yet", {
          description: `Buy or switch off: ${missing.map((item) => item.name).join(", ")}.`,
        });
        return false;
      }
      return api.saveTruckDesign(toSaved(state), truckId, { base });
    },
  });
  const truckState = work.value;
  const setTruckState = work.setValue;

  // Update truck state helper - instant, no debounce
  const updateState = useCallback((updates) => {
    setTruckState(prev => (
      Object.entries(updates).every(([key, value]) => prev[key] === value) ? prev : { ...prev, ...updates }
    ));
  }, [setTruckState]);

  // Arriving from a style idea: that vehicle, color and name, still unsaved, with a way back.
  useEffect(() => {
    if (work.status !== "ready" || !styleIdea.current) return;
    const { truckModel, paintId } = styleIdea.current;
    const name = String(styleIdea.current.name || "").slice(0, 28);
    styleIdea.current = null;
    navigate(".", { replace: true, state: null });
    if (!vehicleById[truckModel]) return;
    const before = work.value;
    const paint = PAINT_CATALOG.find((item) => item.id === paintId);
    const takeName = Boolean(name) && !before.businessName.trim();
    updateState({ truckModel, ...(paint && { paintId: paint.id, primaryColor: paint.hex }), ...(takeName && { businessName: name }) });
    if (takeName) setIdeaName(name);
    if (before.truckModel !== DEFAULT_TRUCK.truckModel || before.paintId !== DEFAULT_TRUCK.paintId) {
      undoToast(name ? `Started from ${name}` : "Started from a style idea", () => setTruckState(before));
    }
  }, [work.status, work.value, navigate, updateState, setTruckState]);

  usePinnedTop(stageRef, tabsRef);

  // After a tab change, bring the top of the new controls back up to the tab bar.
  useEffect(() => {
    const bar = tabsRef.current?.getBoundingClientRect();
    const panel = panelRef.current?.getBoundingClientRect();
    if (bar && panel && panel.top < bar.bottom + 12) window.scrollBy(0, panel.top - bar.bottom - 12);
  }, [activeTab]);

  const buyUpgrade = async () => {
    const upgrade = offer;
    setOffer(null);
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

  const resetDesign = () => {
    const before = truckState;
    setTruckState(DEFAULT_TRUCK);
    // One stray tap must not cost someone their design.
    undoToast("Design reset", () => setTruckState(before));
  };

  const handleLogoUpload = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = ""; // The same file can be picked again.
    if (!file) return;
    setReadingLogo(true);
    try {
      updateState({ logoUrl: await prepareLogo(file) });
      setWindowClosed(true); // The whole side is free.
      toast.success("Logo added");
    } catch (error) {
      toast.error("Logo not added", { description: error.message });
    } finally {
      setReadingLogo(false);
    }
  };

  const fillWithLogo = async () => {
    const picture = new Image();
    picture.src = truckState.logoUrl;
    try {
      await picture.decode();
    } catch {
      toast.error("The logo could not be measured", { description: "Use the size bar instead." });
      return;
    }
    const before = { logoX: truckState.logoX, logoY: truckState.logoY, logoScale: truckState.logoScale, logoRotation: truckState.logoRotation };
    setWindowClosed(true);
    updateState(fillSide(CLOSED_WINDOWS[truckState.truckModel].side, (picture.naturalWidth || 1) / (picture.naturalHeight || 1)));
    undoToast("Logo fills the side", () => updateState(before));
  };

  const removeLogo = () => {
    const logoUrl = truckState.logoUrl;
    updateState({ logoUrl: null });
    undoToast("Logo removed", () => updateState({ logoUrl }));
  };

  if (work.status === "failed") {
    return (
      <PageShell title="Paint Shop" path="/paint-shop">
        <div className={cardClass} role="alert" data-testid="design-load-error">
          <p className="font-semibold">Your saved truck design did not load, so nothing was changed.</p>
          <p className="mt-1 text-zinc-400">{work.error}</p>
          <button type="button" className={`${primaryButton} mt-4`} onClick={work.retry}>Try again</button>
        </div>
        {truckChoice.trucks.length > 1 && <TruckPicker {...truckChoice} />}
      </PageShell>
    );
  }

  if (work.status !== "ready") {
    return (
      <div className="min-h-screen bg-transparent">
        <AppHeader title="Paint Shop" />
        <main className="flex min-h-[60vh] items-center justify-center">
          <div className="text-center" role="status">
            <div className="w-12 h-12 border-4 border-[#EC5B13] border-t-transparent rounded-full animate-spin mx-auto mb-4" />
            <p className="text-zinc-400 font-medium">Loading Paint Shop...</p>
          </div>
        </main>
      </div>
    );
  }

  const selectedPaint = getPaintById(truckState.paintId);
  const isSaved = work.saved && !work.dirty;
  const selectPaint = (paintId) => {
    const paint = getPaintById(paintId);
    updateState({ paintId: paint.id, primaryColor: paint.hex });
  };
  const upgrade = (id) => ({ id, wallet, onBuy: setOffer, buying });
  const upgrades = wallet?.upgrades || [];
  const used = usedUpgrades(truckState);
  const toBuy = upgrades.filter((item) => used.includes(item.id) && !item.owned);
  const allCost = upgrades.reduce((sum, item) => sum + item.cost, 0);
  const firstPurchase = wallet && !wallet.everything && !upgrades.some((item) => item.owned);
  const hasName = Boolean(truckState.businessName.trim());

  return (
    <div className="min-h-screen bg-transparent" data-testid="paint-shop">
      <SEO title="Paint Shop - Foodtruck Apollo" description="Pick your food truck, its color, and its lettering." url="/paint-shop" />
      <AppHeader
        title="Paint Shop"
        actions={
          <>
            <button
              onClick={resetDesign}
              className="flex h-11 w-11 items-center justify-center text-zinc-400 hover:text-white transition-colors rounded-lg hover:bg-white/5"
              title="Reset Design"
              aria-label="Reset design"
              data-testid="reset-design-btn"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              onClick={() => work.save()}
              disabled={work.saving}
              aria-label={work.saving ? "Saving" : isSaved ? "Saved" : "Save design"}
              className="flex h-11 items-center justify-center gap-2 whitespace-nowrap px-3 sm:px-5 bg-[#EC5B13] hover:bg-[#F2742F] text-[#0D0D0D] text-sm font-semibold rounded-full transition-colors disabled:opacity-50"
              data-testid="save-design-btn"
            >
              <Save className="w-4 h-4" aria-hidden="true" />
              <span className="max-[359px]:hidden">{work.saving ? "Saving…" : isSaved ? "Saved" : "Save"}<span className="hidden sm:inline">{!work.saving && !isSaved && " Design"}</span></span>
            </button>
          </>
        }
      />
      <main>
      
      {(wallet?.everything || truckChoice.trucks.length > 1) && (
        <div className="max-w-7xl mx-auto px-6 pt-5"><TruckPicker {...truckChoice} /></div>
      )}

      {/* Phones: the picture sticks under the header while the controls scroll. Held sideways, and on
          large screens: two columns. */}
      <div className="mx-auto max-w-7xl px-3 pb-3 sideways:grid sideways:grid-cols-2 sideways:items-start sideways:gap-3 lg:grid lg:grid-cols-[1.2fr_1fr] lg:items-start lg:gap-6 lg:p-6">
        <div className="sticky top-16 z-40 -mx-3 bg-[#0D0D0D] px-3 py-2 sideways:mx-0 sideways:bg-transparent sideways:px-0 lg:top-[88px] lg:mx-0 lg:bg-transparent lg:p-0" ref={stageRef} data-testid="stage">
          <div className="mx-auto aspect-[3/2] w-[min(100%,48vh)] sideways:w-[min(100%,calc((100vh-9rem)*1.5))] lg:w-full">
            <TruckCanvas
              state={truckState}
              closed={windowClosed}
              onClosed={setWindowClosed}
              moving={activeTab}
              onDragText={(letteringX, letteringY) => updateState({ letteringX, letteringY })}
              onDragLogo={(logoX, logoY) => updateState({ logoX, logoY })}
            />
          </div>
        </div>

        <div className="smoke rounded-2xl p-3 sm:p-5">
          <ControlTabs activeTab={activeTab} setActiveTab={setActiveTab} barRef={tabsRef} />
          <div className="mb-4 space-y-2">
            {wallet && !["model", "paint"].includes(activeTab) && (
              <div data-testid="capital-balance">
                <p className="flex flex-wrap items-center gap-x-2 text-sm font-semibold text-white">
                  <Coins className="h-4 w-4 shrink-0 text-[#F4793B]" aria-hidden="true" />
                  {wallet.everything ? "Every upgrade is included" : <span><span className="font-mono">{money(wallet.balance)}</span> left to spend</span>}
                  {!wallet.everything && <span className="text-xs font-normal text-zinc-400">Practice money. Nothing is charged.</span>}
                </p>
                {firstPurchase && (
                  <p className="mt-1 text-xs text-zinc-300" data-testid="all-upgrades-cost">
                    All {upgrades.length} upgrades cost {money(allCost)} together. You start with {money(wallet.starting_capital)}, so choose.
                  </p>
                )}
              </div>
            )}
            {walletError && (
              <p role="alert" className="text-sm text-amber-300">
                Upgrade prices did not load. <button type="button" className="font-semibold underline" onClick={reloadWallet}>Try again</button>
              </p>
            )}
            {toBuy.length > 0 && (
              <p className="rounded-lg border border-amber-400/30 bg-amber-400/10 p-2 text-xs text-amber-200" data-testid="to-buy">
                To save, buy or switch off: {toBuy.map((item) => `${item.name} (${money(item.cost)})`).join(", ")}.
              </p>
            )}
            <SaveStatus work={work} />
            {ideaName && truckState.businessName === ideaName && !truckState.sideName && !truckState.signageEnabled && (
              <div className="rounded-lg border border-white/10 p-3 text-sm text-zinc-200" data-testid="idea-name">
                <p>The name "{ideaName}" came with your idea. It shows on the vehicle with Truck lettering or a Roof sign.</p>
                <button type="button" className={`${secondaryButton} mt-2`} onClick={() => { updateState({ sideName: true }); setActiveTab("lettering"); }}>
                  Try it on the side
                </button>
              </div>
            )}
          </div>

          <div className="space-y-6" ref={panelRef}>

            {/* MODEL TAB */}
            {activeTab === "model" && (
              <VehiclePicker
                models={PICKER_MODELS}
                selectedId={truckState.truckModel}
                paintHex={selectedPaint.hex}
                onSelect={(id) => updateState({ truckModel: id })}
              />
            )}

            {/* PAINT TAB */}
            {activeTab === "paint" && (
              <div data-testid="paint-color-section">
                <p className="mb-3 text-sm font-semibold text-white">{PAINT_CATALOG.length} colors, all free</p>
                <div className="grid grid-cols-5 gap-1 min-[390px]:grid-cols-6 sm:gap-2">
                  {PAINT_CATALOG.map((paint) => {
                    const isSelected = truckState.paintId === paint.id;
                    return (
                      <button
                        key={paint.id}
                        type="button"
                        onClick={() => selectPaint(paint.id)}
                        aria-pressed={isSelected}
                        aria-label={`Paint ${paint.id}, ${paint.name}`}
                        title={`${paint.id}. ${paint.name}`}
                        className={`flex aspect-square w-full items-center justify-center rounded-lg border border-white/20
                          ${isSelected ? "ring-2 ring-inset ring-[#EC5B13] border-[#EC5B13]" : "hover:border-white/60"}`}
                        style={{ backgroundColor: paint.hex }}
                        data-testid={`paint-list-option-${paint.id}`}
                      >
                        {isSelected && (
                          <span className="rounded-full bg-black/70 p-1">
                            <Check className="h-4 w-4 text-white" aria-hidden="true" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-3 text-sm text-zinc-300">#{selectedPaint.id} · {selectedPaint.name}</p>
              </div>
            )}

            {/* WRAPS TAB */}
            {activeTab === "wraps" && (
              <>
                <UpgradeBar {...upgrade("wrap")} />
                <div role="group" aria-label="Wrap pattern" className="grid grid-cols-3 gap-2">
                  {Object.entries(WRAP_PATTERNS).map(([key, pattern]) => (
                    <button
                      key={key} type="button" aria-pressed={truckState.wrapPattern === key}
                      onClick={() => updateState({ wrapPattern: key })}
                      className={`rounded-lg border p-2 text-center ${truckState.wrapPattern === key ? "border-[#EC5B13] bg-[#EC5B13]/10" : "border-white/10"}`}
                    >
                      <span className="mb-2 block h-8 w-full rounded bg-zinc-700" style={{ background: pattern.css || "#374151", backgroundSize: pattern.size || "auto" }} />
                      <span className="text-xs text-zinc-300">{pattern.name}</span>
                    </button>
                  ))}
                </div>
                {truckState.wrapPattern !== "none" && (
                  <Slider
                    label={`Wrap strength: ${Math.round(truckState.wrapOpacity * 100)}%`}
                    min="0" max="1" step="0.05" value={truckState.wrapOpacity}
                    onChange={(e) => updateState({ wrapOpacity: parseFloat(e.target.value) })}
                  />
                )}
              </>
            )}

            {/* LETTERING TAB */}
            {activeTab === "lettering" && (
              <>
                <NameField
                  id="business-name" label="Business name" testId="business-name-input" value={truckState.businessName}
                  onChange={(businessName) => updateState({
                    businessName,
                    // Typing a first name puts it on the side, unless it is there for the roof sign.
                    ...(!hasName && businessName.trim() && !truckState.signageEnabled && { sideName: true }),
                  })}
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm text-zinc-200">Name on the side</span>
                  <Toggle label="Name on the side" on={truckState.sideName} onChange={(sideName) => updateState({ sideName })} />
                </div>
                <UpgradeBar {...upgrade("lettering")} />
                {truckState.sideName && (
                  <>
                    {hasName && <p className="text-xs text-zinc-400">Drag the name on the picture to move it.</p>}
                    <div role="group" aria-label="Lettering style" className="grid grid-cols-3 gap-2">
                      {Object.entries(LETTERING_FONTS).map(([key, font]) => (
                        <button
                          key={key} type="button" aria-pressed={truckState.letteringFont === key}
                          onClick={() => updateState({ letteringFont: key })}
                          className={`rounded-lg border p-2 text-center text-sm text-zinc-200 ${truckState.letteringFont === key ? "border-[#EC5B13] bg-[#EC5B13]/10" : "border-white/10"}`}
                          style={{ fontFamily: font.fontFamily }}
                        >
                          {font.name}
                        </button>
                      ))}
                    </div>
                    <div>
                      <p className="mb-2 text-sm text-zinc-300">Text color</p>
                      <div role="group" aria-label="Text color" className="flex flex-wrap gap-2">
                        {LETTER_COLORS.map(([hex, name]) => (
                          <button
                            key={hex} type="button" aria-label={name} aria-pressed={truckState.letteringColor === hex}
                            onClick={() => updateState({ letteringColor: hex })}
                            className={`h-11 w-11 rounded-full border-2 ${truckState.letteringColor === hex ? "border-[#EC5B13] ring-2 ring-[#EC5B13]" : "border-white/30"}`}
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>
                    <Slider
                      label={`Text size: ${["XS", "S", "M", "L", "XL"][truckState.letteringSize - 1]}`}
                      min="1" max="5" value={truckState.letteringSize}
                      onChange={(e) => updateState({ letteringSize: parseInt(e.target.value, 10) })}
                    />
                    <div>
                      <p className="mb-2 text-sm text-zinc-300">Text outline</p>
                      <Choices label="Text outline" options={[["none", "None"], ["thin", "Thin"], ["bold", "Bold"]]} value={truckState.letteringOutline} onChange={(letteringOutline) => updateState({ letteringOutline })} />
                    </div>
                  </>
                )}
              </>
            )}

            {/* LOGO TAB */}
            {activeTab === "logo" && (
              <>
                <UpgradeBar {...upgrade("logo")} />
                {truckState.logoUrl && (
                  <img src={truckState.logoUrl} alt="Your logo" className="h-32 w-full rounded-lg bg-white/[0.06] object-contain" />
                )}
                <div className="flex flex-wrap gap-2">
                  <label className={`${truckState.logoUrl ? secondaryButton : "flex h-32 w-full flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-white/20 text-sm text-zinc-200"} relative cursor-pointer focus-within:outline focus-within:outline-2 focus-within:outline-[#EC5B13]`}>
                    <Upload className={truckState.logoUrl ? "h-4 w-4" : "h-8 w-8 text-zinc-400"} aria-hidden="true" />
                    <span>{readingLogo ? "Opening…" : truckState.logoUrl ? "Change picture" : "Choose your logo"}</span>
                    {!truckState.logoUrl && <span className="text-xs text-zinc-400">JPG, PNG, WebP or SVG</span>}
                    <input type="file" accept={LOGO_ACCEPT} onChange={handleLogoUpload} disabled={readingLogo} className="sr-only" data-testid="logo-input" />
                  </label>
                  {truckState.logoUrl && (
                    <button type="button" className={secondaryButton} onClick={removeLogo} data-testid="remove-logo">
                      <Trash2 className="h-4 w-4" aria-hidden="true" /> Remove logo
                    </button>
                  )}
                </div>
                {truckState.logoUrl && (
                  <>
                    {CLOSED_WINDOWS[truckState.truckModel] && (
                      <div className="space-y-2">
                        <button type="button" className={secondaryButton} onClick={fillWithLogo} data-testid="fill-side">
                          <Maximize2 className="h-4 w-4" aria-hidden="true" /> Fill the whole side
                        </button>
                        <p className="text-xs text-zinc-400">
                          Drag the logo to move it. {CLOSED_WINDOWS[truckState.truckModel].shutters
                            ? "With the shutters up, the part of the logo on them is out of sight."
                            : "With the window open, the part of the logo on the hatch is out of sight."}
                        </p>
                      </div>
                    )}
                    <Slider label={`Size: ${truckState.logoScale.toFixed(1)}x`} min="0.5" max={LOGO_MAX_SCALE} step="0.1" value={truckState.logoScale} onChange={(e) => updateState({ logoScale: parseFloat(e.target.value) })} />
                    <Slider label={`Tilt: ${truckState.logoRotation}°`} min="-45" max="45" value={truckState.logoRotation} onChange={(e) => updateState({ logoRotation: parseInt(e.target.value, 10) })} />
                    <div className="grid grid-cols-2 gap-4">
                      <Slider label={`Left to right: ${truckState.logoX}%`} min="10" max="90" value={truckState.logoX} onChange={(e) => updateState({ logoX: parseInt(e.target.value, 10) })} />
                      <Slider label={`Top to bottom: ${truckState.logoY}%`} min="10" max="90" value={truckState.logoY} onChange={(e) => updateState({ logoY: parseInt(e.target.value, 10) })} />
                    </div>
                  </>
                )}
              </>
            )}

            {/* EXTRAS TAB */}
            {activeTab === "extras" && (
              <>
                <Extra title="Awning" on={truckState.awningEnabled} onChange={(awningEnabled) => updateState({ awningEnabled })} upgrade={upgrade("awning")}>
                  <Choices label="Awning style" options={[["solid", "Solid"], ["striped", "Striped"], ["scalloped", "Scalloped"]]} value={truckState.awningStyle} onChange={(awningStyle) => updateState({ awningStyle })} />
                  <ColorField label="Awning color" value={truckState.awningColor} onChange={(awningColor) => updateState({ awningColor })} />
                </Extra>
                <Extra title="LED underglow" on={truckState.lightsEnabled} onChange={(lightsEnabled) => updateState({ lightsEnabled })} upgrade={upgrade("underglow")}>
                  <ColorField label="Light color" value={truckState.lightsColor} onChange={(lightsColor) => updateState({ lightsColor })} />
                </Extra>
                <Extra title="Roof sign" on={truckState.signageEnabled} onChange={(signageEnabled) => updateState({ signageEnabled })} upgrade={upgrade("sign")}>
                  <NameField id="sign-name" label="Name on the sign" testId="sign-name-input" value={truckState.businessName} onChange={(businessName) => updateState({ businessName })} />
                  {truckState.sideName && hasName && (
                    <div className="text-xs text-zinc-300" data-testid="sign-side-note">
                      <p>This name is also on the side, which uses Truck lettering.</p>
                      <button type="button" className={`${secondaryButton} mt-2`} onClick={() => updateState({ sideName: false })}>Show it on the sign only</button>
                    </div>
                  )}
                  <label className="flex min-h-[44px] items-center gap-3 text-sm text-zinc-300">
                    <input type="checkbox" checked={truckState.signageIlluminated} onChange={(e) => updateState({ signageIlluminated: e.target.checked })} className="h-5 w-5 accent-[#EC5B13]" />
                    Lit up
                  </label>
                </Extra>
                <Extra title="Racing stripe" on={truckState.racingStripeEnabled} onChange={(racingStripeEnabled) => updateState({ racingStripeEnabled })} upgrade={upgrade("stripe")}>
                  <Choices label="Stripe width" options={[["thin", "Thin"], ["medium", "Medium"], ["bold", "Bold"]]} value={truckState.racingStripeWidth} onChange={(racingStripeWidth) => updateState({ racingStripeWidth })} />
                  <ColorField label="Stripe color" value={truckState.racingStripeColor} onChange={(racingStripeColor) => updateState({ racingStripeColor })} />
                </Extra>
              </>
            )}

          </div>
        </div>

      </div>

      <div className="max-w-7xl mx-auto px-6 pb-8">
        <Link to="/truck-showroom" className="inline-flex min-h-[44px] items-center text-sm font-semibold text-[#F4793B] underline">Need a starting point? See the Style Ideas</Link>
      </div>
      </main>
      <Dialog
        open={Boolean(offer)} onClose={() => setOffer(null)} title={offer ? `Buy ${offer.name}?` : ""}
        actions={(
          <>
            <button type="button" className={secondaryButton} onClick={() => setOffer(null)}>Not now</button>
            <button type="button" className={primaryButton} onClick={buyUpgrade} data-autofocus data-testid="confirm-buy">Buy it</button>
          </>
        )}
      >
        {offer && wallet && (
          <div className="space-y-2 text-sm text-zinc-300">
            <p>{NEEDS[offer.id]}</p>
            <p>It costs {money(offer.cost)} practice money. You will have {money(wallet.balance - offer.cost)} left.</p>
            <p>You cannot give it back.</p>
          </div>
        )}
      </Dialog>
      <SiteFooter />
    </div>
  );
};

export default PaintShop;
