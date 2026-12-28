import { equipmentById } from "@/config/equipment";
import { dollars, listPieces, rectFor, totalPrice } from "@/lib/kitchenGeometry.mjs";

const GROUPS = [
  ["inside", "In the kitchen"],
  ["under", "Under the truck"],
  ["noSpace", "Takes no floor space"],
  ["aside", "Set aside: does not fit"],
];

/** The numbered list that matches the plan. Tap a line to pick that piece. */
const TruckTab = ({ items, selectedId, onPick, onAddSome }) => {
  const list = listPieces(items);
  if (!GROUPS.some(([key]) => list[key].length)) {
    return (
      <div className="py-6 text-center">
        <p className="text-zinc-300">Your kitchen is empty.</p>
        <button type="button" onClick={onAddSome} className="mt-3 min-h-[44px] rounded-xl bg-[#EC5B13] px-5 text-sm font-bold text-[#0D0D0D]">Add your first piece</button>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      {GROUPS.filter(([key]) => list[key].length).map(([key, title]) => (
        <section key={key} data-testid={`group-${key}`}>
          <h2 className="font-heading text-xl text-white">{title}</h2>
          <ul className="mt-2 space-y-1.5">
            {list[key].map((item) => {
              const equipment = equipmentById(item.equipmentId);
              const picked = item.id === selectedId;
              const rect = key === "inside" ? rectFor(item) : null;
              return (
                <li key={item.id}>
                  <button type="button" aria-pressed={picked} onClick={() => onPick(picked ? null : item.id)} className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2 text-left ${picked ? "border-[#EC5B13] bg-[#EC5B13]/15" : "border-white/10 bg-white/[0.04]"}`}>
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-black/60 font-mono text-xs font-bold text-white">{list.numbers.get(item.id) ?? "–"}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold leading-snug text-white">{equipment.name}</span>
                      {equipment.w && <span className="block font-mono text-xs text-zinc-400">{rect ? rect.width : equipment.w} × {rect ? rect.depth : equipment.d} in</span>}
                    </span>
                    <span className="shrink-0 font-mono text-sm text-[#F4793B]">{dollars(equipment.price)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <p className="flex justify-between border-t border-white/15 pt-3 font-bold text-white">
        <span>Total{list.aside.length ? " (set-aside pieces not counted)" : ""}</span>
        <span className="font-mono">{dollars(totalPrice(items))}</span>
      </p>
    </div>
  );
};

export default TruckTab;
