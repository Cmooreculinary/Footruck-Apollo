import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import NumberField from "@/components/NumberField";
import { fieldClass, primaryButton, secondaryButton } from "@/components/PageShell";
import { PRICE_NOTE } from "@/config/equipment";
import { VEHICLES, vehicleById } from "@/config/vehicles";
import { VEHICLE_SIZES } from "@/config/vehicleSizes";
import { dollars, feetText, floorUse, totalPrice } from "@/lib/kitchenGeometry.mjs";

const SIDES = [
  { key: "width", title: "Inside length, front to back", min: 36, max: 600 },
  { key: "depth", title: "Inside width, side to side", min: 24, max: 240 },
];
const split = (inches) => ({ feet: Math.floor(Math.round(inches) / 12), inches: Math.round(inches) % 12 });

// Remounted (by its key) whenever the size in use changes, so the boxes always start from it.
const OwnSize = ({ kitchen, onSize }) => {
  const [typed, setTyped] = useState(() => ({ width: split(kitchen.width), depth: split(kitchen.depth) }));
  const total = (key) => (typed[key].feet || 0) * 12 + (typed[key].inches || 0);
  const [unread, setUnread] = useState({}); // boxes that hold something other than a number
  const wrong = SIDES.find(({ key, min, max }) => total(key) < min || total(key) > max);
  const blocked = Boolean(wrong) || Object.values(unread).some(Boolean);
  const changed = SIDES.some(({ key }) => total(key) !== Math.round(kitchen[key]));
  const set = (key, part) => (value, { error }) => {
    setUnread((now) => ({ ...now, [key + part]: Boolean(error) }));
    setTyped((now) => ({ ...now, [key]: { ...now[key], [part]: value } }));
  };

  return (
    <form onSubmit={(event) => { event.preventDefault(); if (!blocked) onSize(kitchen.vehicle, total("width"), total("depth")); }} className="space-y-3">
      {SIDES.map(({ key, title }) => (
        <fieldset key={key}>
          <legend className="mb-1 text-sm font-semibold text-zinc-200">{title}</legend>
          <div className="grid grid-cols-2 gap-2">
            <NumberField id={`${key}-feet`} label={`${title}, feet`} hideLabel suffix="ft" whole min={0} value={typed[key].feet} onChange={set(key, "feet")} />
            <NumberField id={`${key}-inches`} label={`${title}, inches`} hideLabel suffix="in" whole min={0} value={typed[key].inches} onChange={set(key, "inches")} />
          </div>
        </fieldset>
      ))}
      {changed && wrong && <p role="alert" className="text-sm text-red-300">{wrong.title} should be between {feetText(wrong.min)} and {feetText(wrong.max)}.</p>}
      <button type="submit" disabled={!changed || blocked} className={`${secondaryButton} w-full`}>Use this size</button>
    </form>
  );
};

const SizeTab = ({ kitchen, onSize, onExport, onShop, exporting, picker }) => {
  const usual = VEHICLE_SIZES[kitchen.vehicle];
  const measured = usual.width !== kitchen.width || usual.depth !== kitchen.depth;
  const categories = [...new Set(VEHICLES.map((vehicle) => vehicle.category))];
  return (
    <div className="space-y-5">
      {picker}
      <section className="space-y-3">
        <label className="block">
          <span className="mb-1 block text-sm font-semibold text-zinc-200">Your truck, trailer or cart</span>
          <select value={kitchen.vehicle} onChange={(event) => { const next = VEHICLE_SIZES[event.target.value]; onSize(event.target.value, next.width, next.depth); }} className={fieldClass}>
            {categories.map((category) => (
              <optgroup key={category} label={category}>
                {VEHICLES.filter((vehicle) => vehicle.category === category).map((vehicle) => <option key={vehicle.id} value={vehicle.id}>{vehicle.name}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        <p className="text-sm text-zinc-300" data-testid="size-note">
          {measured
            ? `Using ${feetText(kitchen.width)} × ${feetText(kitchen.depth)}. A typical ${vehicleById[kitchen.vehicle].name} is ${feetText(usual.width)} × ${feetText(usual.depth)}.`
            : `${feetText(usual.width)} × ${feetText(usual.depth)} is a typical size, measure yours.`}
        </p>
        <OwnSize key={`${kitchen.vehicle}-${kitchen.width}-${kitchen.depth}`} kitchen={kitchen} onSize={onSize} />
      </section>
      <section className="smoke rounded-2xl p-4">
        <p className="text-sm text-zinc-300">Equipment on this plan</p>
        <p className="font-mono text-3xl font-bold text-[#F4793B]" data-testid="kitchen-total">{dollars(totalPrice(kitchen.equipment))}</p>
        <p className="mt-1 text-sm text-zinc-300">{floorUse(kitchen.equipment, kitchen)}% of the floor has something standing on it.</p>
        <p className="mt-2 text-xs text-zinc-400">{PRICE_NOTE}</p>
        <button type="button" onClick={onExport} disabled={exporting} className={`${primaryButton} mt-3 w-full`}>
          {exporting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Download className="h-4 w-4" aria-hidden="true" />}
          Print plan (PDF)
        </button>
        {kitchen.equipment.length > 0 && (
          <button type="button" onClick={onShop} className={`${secondaryButton} mt-3 w-full`} data-testid="to-shopping-list">Put these on my shopping list</button>
        )}
      </section>
    </div>
  );
};

export default SizeTab;
