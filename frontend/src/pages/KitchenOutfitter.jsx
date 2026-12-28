import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, ListChecks, Search, X } from "lucide-react";
import PageShell, { fieldClass, secondaryButton } from "@/components/PageShell";
import { EQUIPMENT, EQUIPMENT_CATEGORIES, GLOSSARY, PRICE_NOTE, equipmentById, searchEquipment } from "@/config/equipment";
import usePinnedTop from "@/hooks/usePinnedTop";
import useSavedWork from "@/hooks/useSavedWork";
import { useTrucks } from "@/hooks/useTrucks";
import { apiClient } from "@/lib/api";
import { undoToast } from "@/lib/undoToast";
import ItemCard from "@/components/showroom/ItemCard";
import ItemDialog from "@/components/showroom/ItemDialog";
import MyList from "@/components/showroom/MyList";
import { WordChips } from "@/components/showroom/Words";
import {
  EQUIPMENT_BUILD, addItem, dollars, fromBatch, piecesOf, removeItem, restoreItems, setQuantity, swappedBy, toBatch, totalOf, withKitchen,
} from "@/components/showroom/list.mjs";

const PRICE_LEVELS = [["", "Any price"], ["low", "Lower price"], ["mid", "Middle"], ["top", "Top end"]];
const EMPTY = [];

const loadList = () => apiClient.getScaledBatches()
  .then((saved) => saved.find((batch) => batch.recipe_name === EQUIPMENT_BUILD) || null);
const saveList = (list, _options, { base }) => apiClient.saveScaledBatch(toBatch(list), { base });

const KitchenOutfitter = () => {
  const work = useSavedWork({ key: "equipment-list", load: loadList, save: saveList, fromSaved: fromBatch, initial: EMPTY });
  const list = work.value || EMPTY;
  const ready = work.status === "ready";
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const view = params.get("view") === "list" ? "list" : "browse";
  const [category, setCategory] = useState("vehicles");
  const [level, setLevel] = useState("");
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState(null);
  const bar = useRef(null);
  usePinnedTop(bar);

  // The kitchen's floor plan, to offer its pieces for this list.
  const { truckId, ready: trucksReady } = useTrucks();
  const [placed, setPlaced] = useState([]);
  useEffect(() => {
    if (!trucksReady) return undefined;
    let active = true;
    apiClient.getLatestKitchenLayout(truckId).then((layout) => { if (active) setPlaced(layout?.equipment || []); }).catch(() => {});
    return () => { active = false; };
  }, [trucksReady, truckId]);
  const fromKitchen = withKitchen(list, placed);
  const takeKitchen = () => {
    const before = list;
    work.setValue(fromKitchen.list);
    undoToast(`Added ${fromKitchen.added} ${fromKitchen.added === 1 ? "piece" : "pieces"} from your kitchen`, () => work.setValue(before));
  };

  const matches = searchEquipment(query).filter((item) => !level || item.tier === level);
  // While searching, the category with the closest match comes first.
  const closest = (id) => (query.trim() ? matches.findIndex((item) => item.cat === id) : 0);
  const groups = EQUIPMENT_CATEGORIES
    .filter(({ id }) => category === "all" || category === id)
    .map((group) => ({ ...group, items: matches.filter((item) => item.cat === group.id) }))
    .filter((group) => group.items.length)
    .sort((a, b) => closest(a.id) - closest(b.id));
  const found = groups.reduce((sum, group) => sum + group.items.length, 0);
  const choices = [{ id: "all", name: "Everything" }, ...EQUIPMENT_CATEGORIES]
    .map(({ id, name }) => ({ id, name, count: id === "all" ? matches.length : matches.filter((item) => item.cat === id).length }));
  const listed = (id) => list.some((entry) => entry.id === id);

  // A new search looks everywhere; picking a category afterwards narrows it.
  const search = (text) => {
    if (!query && text) setCategory("all");
    setQuery(text);
  };
  const show = (next) => {
    setParams(next === "list" ? { view: "list" } : {});
    window.scrollTo(0, 0);
  };

  const takeOff = (entries, message) => {
    const removed = entries.map((entry) => [entry, list.indexOf(entry)]);
    undoToast(message, () => work.setValue((now) => restoreItems(now, removed)));
  };
  const add = (id) => {
    const out = swappedBy(list, id);
    work.setValue((now) => addItem(now, id));
    if (!out.length) return;
    setOpenId(null);
    const removed = out.map((entry) => [entry, list.indexOf(entry)]);
    undoToast(`Swapped in ${equipmentById(id).name}`, () => work.setValue((now) => restoreItems(removeItem(now, id), removed)));
  };
  const remove = (id) => {
    setOpenId(null);
    const entry = list.find((other) => other.id === id);
    if (!entry) return;
    work.setValue((now) => removeItem(now, id));
    takeOff([entry], `Removed ${equipmentById(id).name}`);
  };
  const clear = () => {
    work.setValue(EMPTY);
    takeOff(list, "Cleared your list");
  };
  // The Kitchen Builder reads the saved list, so save it on the way.
  const place = async () => {
    if ((work.dirty || !work.saved) && !(await work.save())) return;
    navigate("/kitchen-builder");
  };

  const openItem = openId && equipmentById(openId);
  const swaps = (id) => swappedBy(list, id).length > 0;

  return (
    <PageShell path="/kitchen-outfitter" wide intro="Find what you need, see what it is for, and build your shopping list.">
      <div className="sticky top-16 z-30 -mx-4 flex items-center gap-2 border-b border-white/10 bg-[#0f151c] px-4 py-2 sm:-mx-6 sm:px-6" ref={bar} data-testid="showroom-bar">
        {view === "browse" ? (
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" aria-hidden="true" />
            <input
              type="search" value={query} onChange={(event) => search(event.target.value)}
              aria-label="Search all equipment" placeholder="Try grill, fridge"
              className={`${fieldClass} !pl-9 ${query ? "!pr-11" : ""} [&::-webkit-search-cancel-button]:hidden`} data-testid="search-input"
            />
            {query && (
              <button type="button" onClick={() => setQuery("")} aria-label="Clear search" className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center text-zinc-300">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        ) : (
          <button type="button" onClick={() => show("browse")} className={`${secondaryButton} mr-auto`}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Keep shopping
          </button>
        )}
        <button
          type="button" onClick={() => show("list")} aria-current={view === "list" ? "page" : undefined}
          className="flex shrink-0 items-center gap-2 rounded-xl bg-[#EC5B13] px-3 py-1 text-left text-[#0D0D0D]" data-testid="my-list-btn"
        >
          <ListChecks className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span className="leading-tight">
            <span className="block text-xs font-bold">My list ({piecesOf(list)})</span>
            <span className="block font-mono text-sm font-semibold">{ready ? dollars(totalOf(list)) : "…"}</span>
          </span>
        </button>
      </div>

      {work.status === "failed" && (
        <div role="alert" className="smoke flex flex-wrap items-center gap-3 rounded-2xl p-4">
          <p className="text-red-300">Your list did not load. {work.error}</p>
          <button type="button" onClick={work.retry} className={secondaryButton}>Try again</button>
        </div>
      )}

      {view === "list" ? (
        <MyList
          work={work} list={list} onRemove={remove} onClear={clear} onAdd={add} onOpen={setOpenId}
          onQuantity={(id, quantity) => work.setValue((now) => setQuantity(now, id, quantity))}
          onBrowse={() => show("browse")} onPlace={place} kitchenPieces={fromKitchen.added} onTakeKitchen={takeKitchen}
        />
      ) : (
        <div className="lg:flex lg:items-start lg:gap-6">
          <nav aria-label="Categories" className="sticky top-32 hidden w-56 shrink-0 lg:block">
            {choices.map(({ id, name, count }) => (
              <button
                key={id} type="button" onClick={() => setCategory(id)} aria-pressed={category === id}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 text-left text-sm font-semibold ${category === id ? "bg-[#EC5B13] text-[#0D0D0D]" : "text-zinc-300 hover:bg-white/5"}`}
              >
                <span>{name}</span><span className="font-mono text-xs">{count}</span>
              </button>
            ))}
          </nav>
          <div className="min-w-0 flex-1 space-y-4">
            <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2 sm:max-w-md lg:grid-cols-1 lg:max-w-52">
              <label className="block text-xs font-semibold text-zinc-300 lg:hidden">
                Category
                <select value={category} onChange={(event) => setCategory(event.target.value)} className={`${fieldClass} mt-1 !px-2 text-sm`} data-testid="category-select">
                  {choices.map(({ id, name, count }) => <option key={id} value={id}>{name} ({count})</option>)}
                </select>
              </label>
              <label className="block text-xs font-semibold text-zinc-300">
                Price level
                <select value={level} onChange={(event) => setLevel(event.target.value)} className={`${fieldClass} mt-1 !px-2 text-sm`} data-testid="price-select">
                  {PRICE_LEVELS.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                </select>
              </label>
            </div>
            <p className="text-sm text-amber-200" data-testid="price-notice">{PRICE_NOTE}</p>
            <p role="status" className="sr-only">{found} of {EQUIPMENT.length} shown</p>

            {groups.map((group) => (
              <section key={group.id} aria-labelledby={`group-${group.id}`} data-testid={`group-${group.id}`}>
                <h2 id={`group-${group.id}`} className="font-heading text-2xl text-white">{group.name}</h2>
                <p className="mb-3 text-sm text-zinc-400">{group.intro}</p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {group.items.map((item) => (
                    <ItemCard
                      key={item.id} item={item} listed={listed(item.id)} swaps={swaps(item.id)} disabled={!ready}
                      onOpen={() => setOpenId(item.id)} onAdd={() => add(item.id)} onRemove={() => remove(item.id)}
                    />
                  ))}
                </div>
              </section>
            ))}

            {!found && (
              <div className="smoke space-y-3 rounded-2xl p-5" data-testid="no-matches">
                <p className="text-zinc-200">
                  {matches.length ? "Nothing in this category matches." : query ? `Nothing matches “${query}”${level ? " at this price level" : ""}.` : "Nothing here at this price level."}
                </p>
                <div className="flex flex-wrap gap-2">
                  {matches.length > 0 && <button type="button" className={secondaryButton} onClick={() => setCategory("all")}>Show {matches.length} in other categories</button>}
                  {level && <button type="button" className={secondaryButton} onClick={() => setLevel("")}>Show any price</button>}
                  {query && <button type="button" className={secondaryButton} onClick={() => setQuery("")}>Clear search</button>}
                </div>
              </div>
            )}

            <section className="pt-4">
              <h2 className="mb-2 font-heading text-xl">Words you will see in store listings</h2>
              <WordChips terms={Object.keys(GLOSSARY)} />
            </section>
          </div>
        </div>
      )}

      <ItemDialog
        item={openItem || null} listed={openItem ? listed(openItem.id) : false} swaps={openItem ? swaps(openItem.id) : false} disabled={!ready}
        onClose={() => setOpenId(null)} onAdd={() => add(openItem.id)} onRemove={() => remove(openItem.id)}
      />
    </PageShell>
  );
};

export default KitchenOutfitter;
