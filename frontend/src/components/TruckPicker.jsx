import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ask } from "@/components/Ask";

const buttonClass = "inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 min-h-[44px] text-sm text-zinc-300 hover:text-white disabled:opacity-50";

// Owners with everything open switch between trucks here. Unsaved changes are kept for each truck, so nothing is asked.
const TruckPicker = ({ trucks, truckId, chooseTruck, addTruck, removeTruck }) => {
  const [name, setName] = useState(null);
  const [busy, setBusy] = useState(false);
  const current = trucks.find((truck) => truck.id === truckId);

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
          onChange={(event) => chooseTruck(event.target.value)}
          className="min-h-[44px] max-w-[200px] rounded-lg border border-white/15 bg-black/40 px-3 text-sm text-white"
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
              onClick={async () => {
                const sure = await ask({
                  title: `Delete ${current?.name}?`, text: "Its design, kitchen and budget go away too. This cannot be undone.", yes: "Delete it", no: "Keep it",
                });
                if (sure) run(() => removeTruck(truckId));
              }}
            >
              <Trash2 className="h-4 w-4" /> Delete
            </button>
          )}
        </>
      ) : (
        <form className="flex flex-wrap gap-2" onSubmit={(event) => { event.preventDefault(); run(() => addTruck(name)); }}>
          <input
            autoFocus required maxLength={60} value={name} aria-label="Name for the new truck" placeholder="Name this truck"
            onChange={(event) => setName(event.target.value)}
            className="min-h-[44px] w-40 rounded-lg border border-white/15 bg-black/40 px-3 text-sm text-white"
          />
          <button type="submit" className={buttonClass} disabled={busy}>Save</button>
          <button type="button" className={buttonClass} onClick={() => setName(null)}>Cancel</button>
        </form>
      )}
    </div>
  );
};

export default TruckPicker;
