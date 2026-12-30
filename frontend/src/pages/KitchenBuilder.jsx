import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import SEO from "@/components/SEO";
import AppHeader from "@/components/AppHeader";
import { SiteFooter } from "@/components/PageShell";
import SaveStatus from "@/components/SaveStatus";
import TruckPicker from "@/components/TruckPicker";
import AddTab from "@/components/kitchen/AddTab";
import ChecksTab from "@/components/kitchen/ChecksTab";
import KitchenPlan from "@/components/kitchen/KitchenPlan";
import PieceBar from "@/components/kitchen/PieceBar";
import SizeTab from "@/components/kitchen/SizeTab";
import TruckTab from "@/components/kitchen/TruckTab";
import { equipmentById } from "@/config/equipment";
import { vehicleById } from "@/config/vehicles";
import { VEHICLE_SIZES } from "@/config/vehicleSizes";
import usePinnedTop from "@/hooks/usePinnedTop";
import useSavedWork from "@/hooks/useSavedWork";
import { useTrucks } from "@/hooks/useTrucks";
import { useWallet } from "@/hooks/useWallet";
import { apiClient } from "@/lib/api";
import { arrangeKitchen, canArrange } from "@/lib/arrangeKitchen.mjs";
import { pdfFailed } from "@/lib/loadProblem";
import { undoToast } from "@/lib/undoToast";
import {
  addPiece, bringIn, checkKitchen, dollars, emptyKitchen, feetText, findFirstAvailablePosition, fitToSize, floorUse,
  fromLayout, isDrawn, listPieces, moveTo, nudge, placementCollides, rectFor, totalPrice, turn,
} from "@/lib/kitchenGeometry.mjs";

const EQUIPMENT_BUILD = "Equipment Build"; // the name the Equipment Showroom saves its list under
const TABS = [["add", "Add"], ["truck", "On the truck"], ["checks", "Checks"], ["size", "Size & cost"]];

const windowSize = () => ({ width: window.innerWidth, height: window.innerHeight });
const useWindowSize = () => {
  const [size, setSize] = useState(windowSize);
  useEffect(() => {
    const read = () => setSize(windowSize());
    window.addEventListener("resize", read);
    return () => window.removeEventListener("resize", read);
  }, []);
  return size;
};

/** Wide screens and sideways phones put the plan on the left and the tabs on the right. */
const layoutFor = ({ width, height }) => {
  const desktop = width >= 1024;
  const sideways = !desktop && width > height && height <= 500;
  if (desktop) return { wide: true, barFirst: false, planHeight: Math.max(220, height - 64 - 52 - 160) };
  // Sideways, the bar sits above the plan so that messages at the bottom never cover it.
  if (sideways) return { wide: true, barFirst: true, planHeight: Math.max(140, height - 64 - 64 - 52 - 4) };
  return { wide: false, barFirst: false, planHeight: Math.max(150, Math.min(320, Math.round(height * 0.3))) };
};

const piecesFromList = (saved, items) => {
  const build = saved.find((batch) => batch.recipe_name === EQUIPMENT_BUILD);
  const wanted = new Map();
  for (const line of build?.ingredients || []) {
    const equipment = equipmentById(line.id);
    if (equipment?.level) wanted.set(equipment, (wanted.get(equipment) || 0) + (Number(line.quantity) || 1));
  }
  return [...wanted].map(([equipment, count]) => ({
    equipment, wanted: count - items.filter((item) => equipmentById(item.equipmentId) === equipment).length,
  })).filter((entry) => entry.wanted > 0);
};

const KitchenBuilder = () => {
  const navigate = useNavigate();
  const truckChoice = useTrucks();
  const { truckId, ready: trucksReady } = truckChoice;
  const { wallet } = useWallet();
  const design = useRef(null);
  const work = useSavedWork({
    key: trucksReady ? `kitchen:${truckId || "first"}` : "kitchen:wait",
    load: async () => {
      if (!trucksReady) return new Promise(() => {});
      const [layout, summary] = await Promise.all([
        apiClient.getLatestKitchenLayout(truckId),
        apiClient.getSummary(truckId).catch(() => null),
      ]);
      design.current = summary?.design || null;
      return layout;
    },
    fromSaved: fromLayout,
    initial: () => emptyKitchen(design.current?.vehicle),
    save: (value, _options, { base }) => apiClient.saveKitchenLayout({
      truck_model: value.vehicle,
      interior: { width: value.width, depth: value.depth },
      equipment: value.equipment,
      estimated_cost: totalPrice(value.equipment),
    }, truckId, { base }),
  });
  const { setValue } = work;
  const kitchen = work.status === "ready" ? work.value : null;
  const inside = kitchen ? VEHICLE_SIZES[kitchen.vehicle].inside : true;
  const items = kitchen?.equipment || [];

  const [tab, setTab] = useState("add");
  const [picked, setPicked] = useState(null);
  const [note, setNote] = useState("");
  const [tight, setTight] = useState(null); // { note, extra }: a note that "Arrange it for me" could settle, and the piece that found no spot
  const [arranging, setArranging] = useState(false);
  const [arranged, setArranged] = useState(null); // { before, after }, for putting the pieces back
  const [lookAt, setLookAt] = useState(null);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("");
  const [savedLists, setSavedLists] = useState([]);
  const [exporting, setExporting] = useState(false);
  const top = useRef(null);
  const panel = useRef(null);
  const screen = layoutFor(useWindowSize());
  usePinnedTop(top);

  const selected = items.find((item) => item.id === picked && equipmentById(item.equipmentId)) || null;
  const select = useCallback((id) => { setPicked(id); setNote(""); }, []);

  useEffect(() => {
    let current = true;
    // The list is a shortcut: without it everything can still be added from the full list.
    apiClient.getScaledBatches().then((saved) => { if (current) setSavedLists(saved); }).catch(() => {});
    return () => { current = false; };
  }, [work.signedIn]);
  useEffect(() => { select(null); }, [truckId, select]);

  const fromList = useMemo(() => piecesFromList(savedLists, items), [savedLists, items]);
  const checks = kitchen ? checkKitchen(items, kitchen, inside) : [];
  const problems = checks.filter((check) => check.level === "fix").length;
  const { numbers } = listPieces(items);

  // Undoing a new size or a new arrangement puts the whole plan back, so the offer ends at the next change.
  const planUndo = useRef(null);
  const endPlanUndo = () => { if (planUndo.current !== null) toast.dismiss(planUndo.current); planUndo.current = null; };
  const setEquipment = (equipment) => { endPlanUndo(); setValue((now) => ({ ...now, equipment })); };
  const latest = useRef(null); // what is on screen now, for work that takes a moment; null once the screen is left
  latest.current = kitchen;
  useEffect(() => () => { latest.current = null; }, []);
  /** Applies a move or turn, or says in one line why not. */
  const apply = (id, result) => {
    setPicked(id);
    setNote(result.reason || "");
    if (result.items) setEquipment(result.items);
  };
  const onArrow = (id, by) => apply(id, nudge(items, id, by, kitchen));
  const onDrop = (id, x, y) => apply(id, moveTo(items, id, x, y, kitchen));
  const onTurn = (id) => apply(id, turn(items, id, kitchen));
  const onBringIn = (id) => apply(id, bringIn(items, id, kitchen, inside));
  const onUnder = (id) => apply(id, { items: items.map((item) => (item.id === id ? { ...item, place: "outside" } : item)) });

  const handleQuickAdd = (equipment) => {
    const result = addPiece(items, equipment.id, kitchen, inside);
    if (result.reason) {
      setPicked(null);
      setNote(result.reason);
      setTight(result.item ? { note: result.reason, extra: result.item } : null);
      return;
    }
    setEquipment(result.items);
    const noFloor = equipment.level === "off";
    setPicked(noFloor ? null : result.item.id);
    setNote(result.note);
    setTight(!noFloor && !result.item.place ? { note: result.note } : null);
    if (!noFloor && !result.item.place) setLookAt({ id: result.item.id });
  };

  const onRemove = (id) => {
    const index = items.findIndex((item) => item.id === id);
    const gone = items[index];
    setEquipment(items.filter((item) => item.id !== id));
    select(null);
    undoToast(`Removed ${equipmentById(gone.equipmentId).name}`, () => setValue((now) => {
      let back = gone;
      // Something else may have taken the spot since.
      if (isDrawn(back) && placementCollides(back, rectFor(back), now.equipment, now)) {
        const spot = findFirstAvailablePosition(back, now.equipment, now, inside);
        back = spot ? { ...back, ...spot } : { ...back, place: "aside" };
      }
      const equipment = [...now.equipment];
      equipment.splice(index, 0, back);
      return { ...now, equipment };
    }));
  };

  const onSize = (vehicle, width, depth) => {
    const before = kitchen;
    const equipment = fitToSize(items, { width, depth }, VEHICLE_SIZES[vehicle].inside);
    const newlyAside = equipment.filter((item, i) => item.place === "aside" && items[i].place !== "aside").length;
    endPlanUndo();
    setValue({ vehicle, width, depth, equipment });
    select(null);
    if (newlyAside) {
      const words = `${newlyAside} ${newlyAside === 1 ? "piece does" : "pieces do"} not fit and ${newlyAside === 1 ? "is" : "are"} set aside`;
      setNote(`${words}.`);
      planUndo.current = undoToast(words, () => { setValue(before); setNote(""); });
    }
  };

  const putBack = () => { endPlanUndo(); setValue(arranged.before); setArranged(null); select(null); };
  const arrange = async (extra) => {
    const before = kitchen;
    const pieces = extra ? [...items, extra] : items;
    select(null);
    setArranging(true);
    await new Promise((resolve) => { setTimeout(resolve, 50); }); // let "Arranging" show first
    const equipment = await arrangeKitchen(pieces, before, inside);
    setArranging(false);
    if (latest.current !== before) return; // something was changed meanwhile, or the screen was left: that wins
    const added = extra && equipment.find((item) => item.id === extra.id);
    if (equipment === pieces || added?.place) {
      const tried = extra ? `We tried many ways, and the ${equipmentById(extra.equipmentId).name} does not fit with the rest.` : "We tried many ways and found none better.";
      setNote(`${tried} Take something out, or use a bigger truck.`);
      return;
    }
    const after = { ...before, equipment };
    endPlanUndo();
    setValue(after);
    setArranged({ before, after });
    const more = canArrange(checkKitchen(equipment, before, inside), equipment);
    setNote(more ? `${extra ? "It fits" : "Better"}, but it is still tight. Checks shows what is left.` : "");
    if (extra) { setPicked(extra.id); setLookAt({ id: extra.id }); }
    planUndo.current = undoToast(extra ? `We made room for the ${equipmentById(extra.equipmentId).name}` : "Your pieces are arranged", () => { setValue(before); setArranged(null); select(null); });
  };

  const openTab = (next) => {
    setTab(next);
    // Start the new tab at its top, without losing sight of the plan.
    requestAnimationFrame(() => {
      if (screen.wide) panel.current?.scrollTo({ top: 0 });
      else if (panel.current && top.current) {
        const start = panel.current.getBoundingClientRect().top + window.scrollY - top.current.offsetHeight - 64;
        if (window.scrollY > start) window.scrollTo({ top: Math.max(0, start) });
      }
    });
  };

  const onShow = (check) => {
    const item = items.find((entry) => entry.id === check.pieceId);
    select(check.pieceId);
    setLookAt({ id: check.pieceId });
    setNote(item && !item.place ? check.text : "");
    setTight(canArrange([check], items) ? { note: check.text } : null);
    if (!screen.wide) window.scrollTo({ top: 0 });
  };
  const onFind = (check) => {
    select(null);
    setKind("");
    setQuery(check.find);
    openTab("add");
  };

  // The shopping list reads the saved kitchen, so save it on the way.
  const onShop = async () => {
    if ((work.dirty || !work.saved) && !(await work.save())) return;
    navigate("/kitchen-outfitter?view=list");
  };

  const onExport = async () => {
    setExporting(true);
    try {
      const { exportKitchenPdf } = await import("@/lib/pdf/kitchenPdf");
      await exportKitchenPdf({ kitchen, inside, vehicleName: vehicleById[kitchen.vehicle].name, truckName: design.current?.name || "" });
    } catch (error) {
      pdfFailed(error);
    } finally {
      setExporting(false);
    }
  };

  const bar = kitchen && (
    <PieceBar
      item={selected} note={arranging ? "Arranging your kitchen…" : note} oneRow={screen.wide}
      onArrange={!arranging && note && note === tight?.note ? () => arrange(tight.extra) : null}
      hint={{
        text: items.length ? "Tap a piece to pick it, or drag it with your finger." : "Add a piece below. It shows up on this floor.",
        totals: `${feetText(kitchen.width)} × ${feetText(kitchen.depth)} · ${floorUse(items, kitchen)}% used · ${dollars(totalPrice(items))}`,
      }}
      onArrow={onArrow} onTurn={onTurn} onRemove={onRemove} onUnder={onUnder} onBringIn={onBringIn}
    />
  );

  const plan = kitchen ? (
    <div className={`flex ${screen.barFirst ? "flex-col-reverse" : "flex-col"} px-1`}>
      <KitchenPlan
        kitchen={kitchen} inside={inside} numbers={numbers} selectedId={selected?.id ?? null} maxHeight={screen.planHeight} lookAt={lookAt}
        onSelect={select} onDrop={onDrop} onArrow={onArrow} onRemove={onRemove}
      />
      {bar}
    </div>
  ) : (
    <div className="flex flex-col items-center justify-center gap-3 px-4 text-center" style={{ height: screen.planHeight + (screen.wide ? 52 : 104) }}>
      {work.status === "failed" ? (
        <div role="alert" data-testid="layout-load-error">
          <p className="font-semibold text-white">Your saved kitchen did not load.</p>
          <p className="mt-1 text-sm text-zinc-300">Nothing can be changed until it does, so it cannot be replaced by mistake. {work.error}</p>
          <button type="button" onClick={work.retry} className="mt-3 rounded-lg bg-[#EC5B13] px-5 text-sm font-bold text-[#0D0D0D]">Try again</button>
        </div>
      ) : (
        <p role="status" className="flex items-center gap-2 text-sm text-zinc-300"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Getting your kitchen…</p>
      )}
    </div>
  );

  // Arrow keys move between the tabs, as people who use a keyboard expect.
  const onTabKey = (event) => {
    const at = TABS.findIndex(([id]) => id === tab);
    const next = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: TABS.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const [id] = TABS[(next + TABS.length) % TABS.length];
    openTab(id);
    document.getElementById(`tab-${id}`).focus({ preventScroll: true });
  };
  const tabs = (
    <div role="tablist" aria-label="Kitchen tools" className="flex border-y border-white/10" onKeyDown={onTabKey}>
      {TABS.map(([id, label]) => (
        <button
          key={id} type="button" role="tab" id={`tab-${id}`} aria-selected={tab === id} aria-controls="kitchen-panel" tabIndex={tab === id ? 0 : -1}
          onClick={() => openTab(id)}
          className={`flex h-12 min-w-0 flex-auto items-center justify-center gap-1 border-b-2 px-1 text-xs font-bold min-[360px]:text-sm ${tab === id ? "border-[#EC5B13] text-white" : "border-transparent text-zinc-400"}`}
        >
          <span>{label}</span>
          {id === "checks" && problems > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-300 px-1 font-mono text-xs text-[#0D0D0D]" aria-label={`${problems} to fix`}>{problems}</span>}
        </button>
      ))}
    </div>
  );

  const body = kitchen && (
    <div id="kitchen-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="space-y-3 px-3 py-3 sm:px-4">
      <SaveStatus work={work} />
      {tab === "add" && <AddTab items={items} fromList={fromList} query={query} setQuery={setQuery} kind={kind} setKind={setKind} onAdd={handleQuickAdd} />}
      {tab === "truck" && <TruckTab items={items} selectedId={selected?.id} onPick={(id) => { select(id); if (id) setLookAt({ id }); }} onAddSome={() => openTab("add")} />}
      {tab === "checks" && (
        <ChecksTab
          checks={checks} empty={!items.length} onShow={onShow} onAdd={onFind} arranging={arranging}
          onArrange={canArrange(checks, items) ? () => arrange() : null} onPutBack={arranged && kitchen === arranged.after ? putBack : null}
        />
      )}
      {tab === "size" && (
        <SizeTab
          kitchen={kitchen} onSize={onSize} onExport={onExport} onShop={onShop} exporting={exporting}
          picker={(wallet?.everything || truckChoice.trucks.length > 1) && <TruckPicker {...truckChoice} />}
        />
      )}
    </div>
  );

  return (
    <div className={`bg-transparent text-zinc-100 ${screen.wide ? "" : "min-h-screen"}`}>
      <SEO title="Kitchen Builder - Foodtruck Apollo" description="Lay out your food truck kitchen to scale, see what does not fit, and print the plan with prices." url="/kitchen-builder" />
      <AppHeader
        title="Kitchen Builder"
        actions={(
          <button type="button" onClick={() => work.save()} disabled={!kitchen || work.saving} className="flex h-11 items-center justify-center gap-1.5 rounded-lg bg-[#EC5B13] px-3 text-sm font-bold text-[#0D0D0D] hover:bg-[#F2742F] disabled:opacity-50 sm:px-5" data-testid="save-layout-btn">
            {work.saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Save className="h-4 w-4" aria-hidden="true" />}
            {work.saving ? "Saving" : "Save"}
          </button>
        )}
      />
      {screen.wide ? (
        <main className="mx-auto grid max-w-[1600px] grid-cols-[minmax(0,1fr)_300px] overflow-hidden lg:grid-cols-[minmax(0,1fr)_420px]" style={{ height: `calc(100dvh - ${screen.barFirst ? 128 : 64}px)` }}>
          <div className="min-h-0 self-start pt-1">{plan}</div>
          <div className="flex min-h-0 flex-col border-l border-white/10">
            {tabs}
            {/* relative: words meant only for screen readers must scroll with the list, not stretch the page */}
            <div ref={panel} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain">{body}</div>
          </div>
        </main>
      ) : (
        <main>
          <div ref={top} className="sticky top-16 z-30 bg-[#0f151c] pt-1 shadow-[0_8px_12px_-8px_rgba(0,0,0,0.8)]">
            {plan}
            {tabs}
          </div>
          {/* Tall enough that switching to a short tab does not make the page jump. */}
          <div ref={panel} className="min-h-[60vh]">{body}</div>
        </main>
      )}
      {!screen.wide && <SiteFooter />}
    </div>
  );
};

export default KitchenBuilder;
