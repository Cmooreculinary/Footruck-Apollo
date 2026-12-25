import React, { useMemo, useState, useEffect, useRef } from "react";
import { Lock, Check, ImageOff } from "lucide-react";

export const VEHICLE_CATEGORIES = [
  "Trucks & Vans",
  "Trailers",
  "Carts & Trikes",
  "Kiosks & Pods",
  "Containers",
];

function VehicleImage({ src, alt }) {
  const [failed, setFailed] = useState(false);

  // Reset error state if the photo path changes
  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className="flex aspect-[3/2] w-full flex-col items-center justify-center gap-1.5 bg-[#0D0D0D] text-neutral-500"
        aria-label={`${alt} — photo coming soon`}
      >
        <ImageOff className="h-5 w-5 text-neutral-600" aria-hidden="true" />
        <span className="font-sans text-xs font-medium tracking-wide text-neutral-400">
          Coming soon
        </span>
      </div>
    );
  }

  return (
    <div className="aspect-[3/2] w-full overflow-hidden bg-[#0D0D0D]">
      <img
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        width={768}
        height={512}
        onError={() => setFailed(true)}
        className="h-full w-full object-contain"
      />
    </div>
  );
}

export default function VehiclePicker({ models = {}, selectedId, onSelect }) {
  // Normalize either an object map ({ id: { ... } }) or an array ([{ id, ... }])
  const modelList = useMemo(() => {
    if (Array.isArray(models)) return models;
    return Object.entries(models).map(([key, value]) => ({
      ...value,
      id: value.id || key,
    }));
  }, [models]);

  // Group models by category in the fixed display order
  const grouped = useMemo(() => {
    const map = Object.fromEntries(VEHICLE_CATEGORIES.map((c) => [c, []]));
    for (const model of modelList) {
      const cat = VEHICLE_CATEGORIES.includes(model.category)
        ? model.category
        : VEHICLE_CATEGORIES[0];
      map[cat].push(model);
    }
    return map;
  }, [modelList]);

  // Default active tab to the selected vehicle's category (or first non-empty tab)
  const initialCategory = useMemo(() => {
    const selected = modelList.find((m) => m.id === selectedId);
    if (selected && VEHICLE_CATEGORIES.includes(selected.category)) {
      return selected.category;
    }
    return (
      VEHICLE_CATEGORIES.find((c) => grouped[c].length > 0) ||
      VEHICLE_CATEGORIES[0]
    );
  }, [modelList, selectedId, grouped]);

  const [activeCategory, setActiveCategory] = useState(initialCategory);
  const tabRefs = useRef({});

  // Sync tab if selectedId changes externally
  useEffect(() => {
    const selected = modelList.find((m) => m.id === selectedId);
    if (selected && VEHICLE_CATEGORIES.includes(selected.category)) {
      setActiveCategory(selected.category);
    }
  }, [selectedId, modelList]);

  const activeModels = grouped[activeCategory] || [];

  const handleTabKeyDown = (e, index) => {
    const last = VEHICLE_CATEGORIES.length - 1;
    let nextIndex = null;

    if (e.key === "ArrowRight") nextIndex = index === last ? 0 : index + 1;
    if (e.key === "ArrowLeft") nextIndex = index === 0 ? last : index - 1;
    if (e.key === "Home") nextIndex = 0;
    if (e.key === "End") nextIndex = last;

    if (nextIndex !== null) {
      e.preventDefault();
      const nextCat = VEHICLE_CATEGORIES[nextIndex];
      setActiveCategory(nextCat);
      tabRefs.current[nextCat]?.focus();
    }
  };

  return (
    <section
      aria-label="Select Chassis"
      className="w-full min-w-0 max-w-full"
    >
      {/* Header */}
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="font-heading text-2xl tracking-wider text-white">
          Select Chassis
        </h2>
        <span className="font-mono text-xs text-neutral-400">
          {modelList.length} models
        </span>
      </div>

      {/* Scrollable Category Tabs (no page-level overflow) */}
      <div
        role="tablist"
        aria-label="Vehicle categories"
        className="mb-4 flex w-full gap-2 overflow-x-auto p-1 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {VEHICLE_CATEGORIES.map((category, index) => {
          const isActive = activeCategory === category;
          const count = grouped[category].length;
          return (
            <button
              key={category}
              ref={(el) => {
                tabRefs.current[category] = el;
              }}
              id={`chassis-tab-${index}`}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-controls={isActive ? `chassis-panel-${index}` : undefined}
              tabIndex={isActive ? 0 : -1}
              onClick={() => setActiveCategory(category)}
              onKeyDown={(e) => handleTabKeyDown(e, index)}
              className={[
                "min-h-[44px] shrink-0 rounded-lg border px-3.5 py-2 text-left transition-colors",
                "font-sans text-sm font-medium whitespace-nowrap",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EC5B13] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0D0D0D]",
                isActive
                  ? "border-[#EC5B13] bg-[#EC5B13] text-[#0D0D0D]"
                  : "border-[#2a2a2a] bg-[#1a1a1a] text-neutral-300 hover:border-neutral-600 hover:text-white",
              ].join(" ")}
            >
              <span>{category}</span>
              <span
                className={[
                  "ml-1.5 font-mono text-xs",
                  isActive ? "text-[#0D0D0D]" : "text-neutral-500",
                ].join(" ")}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Vehicle Grid */}
      <div
        role="tabpanel"
        id={`chassis-panel-${VEHICLE_CATEGORIES.indexOf(activeCategory)}`}
        aria-labelledby={`chassis-tab-${VEHICLE_CATEGORIES.indexOf(activeCategory)}`}
        className="grid grid-cols-2 gap-3 sm:grid-cols-3"
      >
        {activeModels.map((model) => {
          const isSelected = model.id === selectedId;
          const isLocked = Boolean(model.locked);

          return (
            <button
              key={model.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelect?.(model.id)}
              className={[
                "group relative flex min-h-[44px] w-full flex-col overflow-hidden rounded-xl border bg-[#1a1a1a] text-left transition-colors",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EC5B13] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0D0D0D]",
                isSelected
                  ? "border-[#EC5B13] ring-1 ring-[#EC5B13]"
                  : "border-[#2a2a2a] hover:border-neutral-600",
              ].join(" ")}
            >
              {model.popular && (
                <span className="absolute top-2 left-2 z-10 text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-[#EC5B13] text-[#0D0D0D] pointer-events-none">
                  ⭐ Most Popular
                </span>
              )}

              <div className="relative">
                {/* Photo / Coming Soon Tile */}
                <VehicleImage
                  src={model.photo}
                  alt={model.name}
                />
                {/* Status badges sit bottom-right of the photo so they never collide with the Most Popular pill */}
                <div className="pointer-events-none absolute bottom-2 right-2 z-10 flex items-center gap-1.5">
                  {isLocked && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#EC5B13] px-2 py-0.5 font-sans text-[11px] font-semibold leading-4 text-[#0D0D0D]">
                      <Lock className="h-3 w-3" aria-hidden="true" />
                      Add-On
                    </span>
                  )}
                  {isSelected && (
                    <span
                      className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#EC5B13] text-[#0D0D0D]"
                      aria-label="Selected"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  )}
                </div>
              </div>

              {/* Text Body */}
              <div className="flex flex-1 flex-col gap-0.5 border-t border-[#2a2a2a] p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-heading text-lg leading-tight tracking-wide text-white">
                    {model.name}
                  </span>
                </div>
                <p className="font-sans text-xs text-neutral-400">
                  Best for: {model.description}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
