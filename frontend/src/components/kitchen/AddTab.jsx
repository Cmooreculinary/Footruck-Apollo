import { Plus, Search } from "lucide-react";
import Picture from "@/components/showroom/Art";
import { fieldClass } from "@/components/PageShell";
import { EQUIPMENT_CATEGORIES, PLACEABLE, searchEquipment, sizeText } from "@/config/equipment";
import { dollars } from "@/lib/kitchenGeometry.mjs";

const Row = ({ equipment, count, wanted, onAdd }) => (
  <li>
    <button type="button" onClick={() => onAdd(equipment)} className="flex w-full items-start gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-2.5 text-left hover:border-[#EC5B13]/60 active:bg-white/10" data-testid={`add-${equipment.id}`}>
      <Picture item={equipment} className="mt-0.5 h-12 w-12 shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold leading-snug text-white">{equipment.name}</span>
        <span className="mt-0.5 block text-xs leading-snug text-zinc-300">{equipment.what}</span>
        <span className="mt-1 block font-mono text-xs text-zinc-400">
          {equipment.level === "off" ? "No floor space" : sizeText(equipment)} · <span className="text-[#F4793B]">{dollars(equipment.price)}</span>
          {count > 0 && <span className="text-emerald-300"> · {count} on truck</span>}
          {wanted > 1 && <span> · {wanted} to add</span>}
        </span>
      </span>
      <span className="flex h-9 w-9 shrink-0 items-center justify-center self-center rounded-lg bg-[#EC5B13] text-[#0D0D0D]"><Plus className="h-5 w-5" aria-hidden="true" /></span>
      <span className="sr-only">Add</span>
    </button>
  </li>
);

/** Everything that can go in a truck, with the Showroom list first and a search that knows everyday words. */
const AddTab = ({ items, fromList, query, setQuery, kind, setKind, onAdd }) => {
  const count = (equipment) => items.filter((item) => item.equipmentId === equipment.id || equipment.was?.includes(item.equipmentId)).length;
  const found = searchEquipment(query, PLACEABLE).filter((equipment) => !kind || equipment.cat === kind);
  // While searching, the category with the closest match comes first.
  const closest = (category) => (query.trim() ? found.indexOf(category.pieces[0]) : 0);
  const groups = EQUIPMENT_CATEGORIES
    .map((category) => ({ ...category, pieces: found.filter((equipment) => equipment.cat === category.id) }))
    .filter((category) => category.pieces.length)
    .sort((a, b) => closest(a) - closest(b));
  const row = (equipment, wanted) => <Row key={equipment.id} equipment={equipment} count={count(equipment)} wanted={wanted} onAdd={onAdd} />;

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Search equipment</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" aria-hidden="true" />
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Grill, fridge, sink" className={`${fieldClass} !pl-9 text-base`} />
        </label>
        <label className="shrink-0">
          <span className="sr-only">Kind of equipment</span>
          <select value={kind} onChange={(event) => setKind(event.target.value)} className={`${fieldClass} !w-32 !px-2 text-sm`}>
            <option value="">All kinds</option>
            {EQUIPMENT_CATEGORIES.filter((category) => PLACEABLE.some((equipment) => equipment.cat === category.id)).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select>
        </label>
      </div>
      {!query && !kind && fromList.length > 0 && (
        <section data-testid="from-list">
          <h2 className="font-heading text-xl text-white">From your equipment list</h2>
          <ul className="mt-2 space-y-2">{fromList.map(({ equipment, wanted }) => row(equipment, wanted))}</ul>
        </section>
      )}
      {groups.map((category) => (
        <section key={category.id}>
          <h2 className="font-heading text-xl text-white">{category.name}</h2>
          <ul className="mt-2 space-y-2">{category.pieces.map((equipment) => row(equipment))}</ul>
        </section>
      ))}
      {!groups.length && (
        <div className="py-4 text-center">
          <p className="text-sm text-zinc-300">Nothing matches “{query}”{kind ? " in this kind" : ""}. Try a simpler word, like “grill” or “sink”.</p>
          <button type="button" onClick={() => { setQuery(""); setKind(""); }} className="mt-2 min-h-[44px] px-3 text-sm font-semibold text-[#F4793B] underline">Show everything</button>
        </div>
      )}
    </div>
  );
};

export default AddTab;
