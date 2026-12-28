import { Check, Plus } from "lucide-react";
import { primaryButton, secondaryButton } from "@/components/PageShell";
import Picture from "./Art";
import { ItemWords } from "./Words";
import { dollars, rangeText } from "./list.mjs";

export const Price = ({ item, large = false }) => (
  <span className="block">
    <span className={`font-mono font-semibold text-white ${large ? "text-3xl" : "text-2xl"}`}>{dollars(item.price)}</span>
    {rangeText(item) && <span className="block text-xs text-zinc-400">{rangeText(item)}</span>}
  </span>
);

/** `must` is true, or what the piece is one kind of: "a fresh water tank". */
export const MustBadge = ({ must }) => (
  <span className="inline-block rounded-md bg-amber-300 px-2 py-1 text-xs font-bold text-[#0D0D0D]">
    {must === true ? "Needed almost everywhere" : `You need ${must} almost everywhere`}
  </span>
);

/** `listed`: on the list. `swaps`: adding it takes another truck or trailer off. */
const ItemCard = ({ item, listed, swaps, disabled, onOpen, onAdd, onRemove }) => {
  const photo = Boolean(item.photo);
  return (
    <article className={`smoke flex min-w-0 flex-col gap-3 rounded-2xl p-3 sm:p-4 ${listed ? "!border-[#EC5B13]" : ""}`} data-testid={`card-${item.id}`}>
      <button type="button" onClick={onOpen} className={`flex min-w-0 rounded-xl text-left ${photo ? "flex-col gap-3" : "items-center gap-3"}`} data-testid={`open-${item.id}`}>
        <Picture item={item} className={photo ? "aspect-[2/1] w-full rounded-xl" : "h-24 w-24 shrink-0 min-[360px]:h-32 min-[360px]:w-32"} />
        <span className="block min-w-0">
          <span className="block break-words text-base font-bold leading-snug text-white">{item.name}</span>
          <span className="mt-1 block"><Price item={item} /></span>
        </span>
      </button>
      {item.must && <p><MustBadge must={item.must} /></p>}
      <p className="text-sm text-zinc-300">{item.what}</p>
      <ItemWords item={item} />
      <div className="mt-auto flex flex-wrap items-center gap-2">
        {listed ? (
          <>
            <span className="flex items-center gap-1 text-sm font-bold text-[#F4793B]"><Check className="h-4 w-4" aria-hidden="true" /> On your list</span>
            <button type="button" onClick={onRemove} className={`${secondaryButton} ml-auto`} aria-label={`Remove from my list: ${item.name}`}>Remove from my list</button>
          </>
        ) : (
          <button type="button" onClick={onAdd} disabled={disabled} className={`${primaryButton} flex-1`} aria-label={`${swaps ? "Pick this one instead" : "Add to my list"}: ${item.name}`}>
            <Plus className="h-4 w-4" aria-hidden="true" /> {swaps ? "Pick this one instead" : "Add to my list"}
          </button>
        )}
      </div>
    </article>
  );
};

export default ItemCard;
