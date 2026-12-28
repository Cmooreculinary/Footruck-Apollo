import { useState } from "react";
import { FileDown, LayoutGrid, Minus, Plus, Trash2 } from "lucide-react";
import SaveStatus from "@/components/SaveStatus";
import { cardClass, primaryButton, secondaryButton } from "@/components/PageShell";
import { PRICE_NOTE } from "@/config/equipment";
import { pdfFailed } from "@/lib/loadProblem";
import Picture from "./Art";
import { MAX_QUANTITY, dollars, missingMusts, piecesOf, rowsOf, totalOf } from "./list.mjs";

const step = "flex h-11 w-11 items-center justify-center rounded-lg border border-white/15 text-white hover:bg-white/10 disabled:opacity-40";

const Row = ({ item, quantity, onQuantity, onRemove, onOpen }) => (
  <li className="space-y-2 py-3" data-testid={`row-${item.id}`}>
    <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 rounded-lg text-left">
      <Picture item={item} className="h-14 w-14 shrink-0 rounded-lg" />
      <span className="min-w-0 flex-1">
        <span className="block break-words font-bold text-white">{item.name}</span>
        <span className="block text-sm text-zinc-400">{dollars(item.price)}{item.cat !== "vehicles" && " each"}</span>
      </span>
    </button>
    <div className="flex flex-wrap items-center gap-2">
      {item.cat !== "vehicles" && (
        <div className="flex items-center gap-1" role="group" aria-label={`How many: ${item.name}`}>
          <button type="button" className={step} disabled={quantity <= 1} onClick={() => onQuantity(quantity - 1)} aria-label={`One fewer ${item.name}`}><Minus className="h-4 w-4" aria-hidden="true" /></button>
          <span className="min-w-8 text-center font-mono text-lg text-white" data-testid="quantity">{quantity}</span>
          <button type="button" className={step} disabled={quantity >= MAX_QUANTITY} onClick={() => onQuantity(quantity + 1)} aria-label={`One more ${item.name}`}><Plus className="h-4 w-4" aria-hidden="true" /></button>
        </div>
      )}
      <button type="button" onClick={onRemove} className={step} aria-label={`Remove from my list: ${item.name}`}><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
      <span className="ml-auto font-mono text-lg font-semibold text-white">{dollars(item.price * quantity)}</span>
    </div>
  </li>
);

const MyList = ({ work, list, onQuantity, onRemove, onClear, onAdd, onOpen, onBrowse, onPlace, kitchenPieces, onTakeKitchen }) => {
  const [making, setMaking] = useState(false);
  const rows = rowsOf(list);
  const missing = missingMusts(list);
  const pieces = piecesOf(list);
  const vehicles = rows.filter(({ item }) => item.cat === "vehicles").length;
  const placeable = rows.some(({ item }) => item.level);

  const makePdf = async () => {
    setMaking(true);
    try {
      const { saveEquipmentListPdf } = await import("@/lib/pdf/equipmentListPdf");
      await saveEquipmentListPdf(list);
    } catch (error) {
      pdfFailed(error);
    } finally {
      setMaking(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6" data-testid="my-list">
      {kitchenPieces > 0 && work.status === "ready" && (
        <section className={cardClass} data-testid="from-kitchen">
          <h2 className="font-heading text-2xl">From your Kitchen Builder</h2>
          <p className="mt-1 text-sm text-zinc-300">Your kitchen has {kitchenPieces} {kitchenPieces === 1 ? "piece" : "pieces"} that {kitchenPieces === 1 ? "is" : "are"} not on this list.</p>
          <button type="button" onClick={onTakeKitchen} className={`${primaryButton} mt-3 w-full sm:w-auto`}><Plus className="h-4 w-4" aria-hidden="true" /> Add {kitchenPieces === 1 ? "it" : "them"} to my list</button>
        </section>
      )}
      <section className={cardClass}>
        <h2 className="font-heading text-2xl">My list</h2>
        <SaveStatus work={work} className="mt-1" />
        {vehicles > 1 && <p role="alert" className="mt-3 rounded-lg border border-amber-300/50 p-3 text-sm text-amber-200">You have {vehicles} trucks or trailers on this list. Remove the ones you are not buying.</p>}
        {rows.length ? (
          <ul className="mt-2 divide-y divide-white/10">
            {rows.map(({ item, quantity }) => (
              <Row key={item.id} item={item} quantity={quantity} onQuantity={(next) => onQuantity(item.id, next)} onRemove={() => onRemove(item.id)} onOpen={() => onOpen(item.id)} />
            ))}
          </ul>
        ) : (
          <div className="mt-3 space-y-3">
            <p className="text-zinc-300">Nothing on your list yet.</p>
            <button type="button" onClick={onBrowse} className={secondaryButton}>Look at equipment</button>
          </div>
        )}
        <p className="mt-2 flex flex-wrap items-baseline justify-between gap-2 border-t border-white/20 pt-3">
          <span className="font-bold text-white">Total, {pieces} {pieces === 1 ? "piece" : "pieces"}</span>
          <span className="font-mono text-3xl font-semibold text-white" data-testid="list-total">{dollars(totalOf(list))}</span>
        </p>
        <p className="mt-2 text-sm text-amber-200" data-testid="price-notice">{PRICE_NOTE}</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" onClick={() => work.save()} disabled={work.status !== "ready" || work.saving} className={`${primaryButton} basis-full sm:basis-0 sm:flex-1`} data-testid="save-build-btn">
            {work.saving ? "Saving…" : "Save my list"}
          </button>
          <button type="button" onClick={makePdf} disabled={!rows.length || making} className={`${secondaryButton} basis-full sm:basis-0 sm:flex-1`}>
            <FileDown className="h-4 w-4" aria-hidden="true" /> {making ? "Making PDF…" : "Save as PDF to print"}
          </button>
          {rows.length > 0 && <button type="button" onClick={onClear} className={`${secondaryButton} basis-full sm:basis-0 sm:flex-1`}>Clear list</button>}
        </div>
      </section>

      <section className={cardClass} data-testid="missing">
        <h2 className="font-heading text-2xl">Needed almost everywhere</h2>
        {missing.length ? (
          <>
            <p className="mt-1 text-sm text-zinc-300">Still missing from your list:</p>
            <ul className="mt-2 divide-y divide-white/10">
              {missing.map((item) => (
                <li key={item.id} className="flex items-center gap-3 py-2">
                  <button type="button" onClick={() => onOpen(item.id)} className="min-w-0 flex-1 rounded-lg text-left">
                    <span className="block break-words font-bold text-white">{item.name}</span>
                    <span className="block text-sm text-zinc-400">{dollars(item.price)}</span>
                  </button>
                  <button type="button" onClick={() => onAdd(item.id)} disabled={work.status !== "ready"} className={secondaryButton} aria-label={`Add to my list: ${item.name}`}>Add</button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="mt-1 text-zinc-300">All of these are on your list. Your health department may ask for more.</p>
        )}
      </section>

      <section className={cardClass}>
        <h2 className="font-heading text-2xl">Will it fit?</h2>
        <p className="mt-1 text-sm text-zinc-300">Put your pieces on a floor plan of your truck. Hand tools and the truck itself are not placed there.</p>
        <button type="button" onClick={onPlace} disabled={!placeable || work.saving} className={`${primaryButton} mt-3 w-full`}>
          <LayoutGrid className="h-4 w-4" aria-hidden="true" /> Place these in the Kitchen Builder
        </button>
      </section>
    </div>
  );
};

export default MyList;
