import { primaryButton, secondaryButton } from "@/components/PageShell";
import Dialog from "@/components/Dialog";
import { sizeText } from "@/config/equipment";
import Picture from "./Art";
import { ItemWords } from "./Words";
import { MustBadge, Price } from "./ItemCard";

const NEEDS = {
  gas: "gas", power: "power", hood: "a hood over it", water: "water", drain: "a drain",
  "240-volt power": "240-volt power", "gas or power": "gas or power",
};

const ItemDialog = ({ item, listed, swaps, disabled, onClose, onAdd, onRemove }) => (
  <Dialog
    open={Boolean(item)}
    onClose={onClose}
    title={item?.name || ""}
    actions={item && (listed ? (
      <>
        <button type="button" onClick={onRemove} className={secondaryButton}>Remove from my list</button>
        <button type="button" onClick={onClose} className={primaryButton}>Done</button>
      </>
    ) : (
      <button type="button" onClick={onAdd} disabled={disabled} className={`${primaryButton} w-full`} data-autofocus>
        {swaps ? "Pick this one instead" : "Add to my list"}
      </button>
    ))}
  >
    {item && (
      <div className="space-y-3" data-testid="item-dialog">
        <Picture item={item} className={item.photo ? "aspect-[2/1] w-full rounded-xl" : "mx-auto h-40 w-40"} />
        <Price item={item} large />
        {listed && <p role="status" className="text-sm font-bold text-[#F4793B]">On your list</p>}
        {item.must && <p><MustBadge must={item.must} /></p>}
        <p className="text-zinc-100">{item.what}</p>
        {item.tip && <p className="text-sm text-zinc-300"><strong className="text-white">Good to know:</strong> {item.tip}</p>}
        {item.needs && <p className="text-sm text-zinc-300"><strong className="text-white">It needs:</strong> {item.needs.map((need) => NEEDS[need] || need).join(", ")}</p>}
        {sizeText(item) && (
          <p className="text-sm text-zinc-300">
            <strong className="text-white">Size:</strong> {sizeText(item)}
            {item.w && ` (${item.h ? "wide × deep × high" : "wide × deep"})`}
          </p>
        )}
        <ItemWords item={item} all />
      </div>
    )}
  </Dialog>
);

export default ItemDialog;
