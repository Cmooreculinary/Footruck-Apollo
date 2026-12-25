import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

const buttonClass = "inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 min-h-[44px] text-sm text-zinc-300 hover:text-white disabled:opacity-50";

// Pro owners switch between trucks here. Changing trucks replaces what is on screen, so ask first.
const TruckPicker = ({ trucks, truckId, chooseTruck, addTruck, removeTruck, hasUnsavedWork = false }) => {
  const [name, setName] = useState(null);
  const [busy, setBusy] = useState(false);
  const current = trucks.find((truck) => truck.id === truckId);

  const mayLeave = () => !hasUnsavedWork || window.confirm("Changes you have not saved on this truck will be lost. Continue?");

  const run = async (action) => {
    setBusy(true);
    try {
      await action();
      setName(null);
    } catch (error) {
      toast.error("That did not work", { description: error.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="truck-picker">
      <label className="flex items-center gap-2 text-sm text-zinc-400">
        Working on
        <select
          value={truckId ?? ""} disabled={busy}
          onChange={(event) => { if (mayLeave()) chooseTruck(event.target.value); }}
          className="min-h-[44px] max-w-[200px] rounded-lg border border-white/15 bg-[#14171f] px-3 text-sm text-white"
        >
          {trucks.map((truck) => <option key={truck.id ?? ""} value={truck.id ?? ""}>{truck.name}</option>)}
        </select>
      </label>
      {name === null ? (
        <>
          <button type="button" className={buttonClass} onClick={() => setName("")}><Plus className="h-4 w-4" /> Add truck</button>
          {truckId && (
            <button
              type="button" className={buttonClass} disabled={busy}
              onClick={() => {
                if (window.confirm(`Delete ${current?.name}, with its design, kitchen and budget? This cannot be undone.`)) run(() => removeTruck(truckId));
              }}
            >
              <Trash2 className="h-4 w-4" /> Delete
            </button>
          )}
        </>
      ) : (
        <form className="flex flex-wrap gap-2" onSubmit={(event) => { event.preventDefault(); if (mayLeave()) run(() => addTruck(name)); }}>
          <input
            autoFocus required maxLength={60} value={name} aria-label="Name for the new truck" placeholder="Name this truck"
            onChange={(event) => setName(event.target.value)}
            className="min-h-[44px] w-40 rounded-lg border border-white/15 bg-[#14171f] px-3 text-sm text-white"
          />
          <button type="submit" className={buttonClass} disabled={busy}>Save</button>
          <button type="button" className={buttonClass} onClick={() => setName(null)}>Cancel</button>
        </form>
      )}
    </div>
  );
};

export default TruckPicker;
