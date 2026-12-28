import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ArrowUpFromLine, ArrowDownToLine, RotateCw, Trash2, Undo2 } from "lucide-react";
import { equipmentById } from "@/config/equipment";
import { isDrawn, rectFor } from "@/lib/kitchenGeometry.mjs";

const MOVES = [
  { label: "Move left", icon: ArrowLeft, by: [-1, 0] },
  { label: "Move up", icon: ArrowUp, by: [0, -1] },
  { label: "Move down", icon: ArrowDown, by: [0, 1] },
  { label: "Move right", icon: ArrowRight, by: [1, 0] },
];

const Key = ({ label, icon: Icon, onClick, className = "" }) => (
  <button type="button" aria-label={label} title={label} onClick={onClick} className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-white/10 text-white active:bg-[#EC5B13] active:text-[#0D0D0D] ${className}`}>
    <Icon className="h-5 w-5" aria-hidden="true" />
  </button>
);

const where = (item, equipment) => {
  if (item.place === "outside") return "Hung under the truck";
  if (item.place === "aside") return "Set aside: does not fit";
  if (!isDrawn(item)) return "Takes no floor space";
  const { width, depth } = rectFor(item);
  return `${width} × ${depth} in${equipment.level === "overhead" ? ", hangs above" : ""}`;
};

/** The one strip under the plan: a hint, or the picked piece and what can be done with it. */
const PieceBar = ({ item, note, hint, oneRow, onArrow, onTurn, onRemove, onUnder, onBringIn }) => {
  const equipment = item && equipmentById(item.equipmentId);
  const height = oneRow ? "h-[52px]" : "h-[104px]";

  if (!item) {
    return (
      <div className={`flex ${height} flex-col justify-center px-3 text-center`} data-testid="piece-bar">
        <p role="status" className={`text-sm leading-snug ${note ? "font-semibold text-amber-300" : "text-zinc-200"}`}>{note || hint.text}</p>
        {!note && <p className="mt-1 font-mono text-xs text-zinc-400">{hint.totals}</p>}
      </div>
    );
  }

  const drawn = isDrawn(item);
  return (
    <div className={`flex ${height} ${oneRow ? "items-center gap-2" : "flex-col justify-center gap-1"} ${oneRow ? "px-2" : ""}`} data-testid="piece-bar">
      <div className={`min-w-0 ${oneRow ? "flex-1" : "px-3"}`}>
        {/* On one row there is no room for both, and what just happened matters more than the name. */}
        {!(oneRow && note) && <p className="truncate text-sm font-bold text-white">{equipment.name}</p>}
        <p role="status" className={`${oneRow && note ? "line-clamp-3" : "line-clamp-2"} text-xs leading-tight ${note ? "font-semibold text-amber-300" : "text-zinc-300"}`}>{note || where(item, equipment)}</p>
      </div>
      <div className="flex shrink-0 justify-center min-[360px]:gap-1">
        {drawn && MOVES.map((move) => <Key key={move.label} label={move.label} icon={move.icon} onClick={() => onArrow(item.id, move.by)} />)}
        {drawn && <Key label="Turn" icon={RotateCw} onClick={() => onTurn(item.id)} />}
        {drawn && equipment.level === "low" && <Key label="Hang under the truck" icon={ArrowDownToLine} onClick={() => onUnder(item.id)} />}
        {item.place && <Key label={item.place === "outside" ? "Bring inside" : "Put back"} icon={item.place === "outside" ? ArrowUpFromLine : Undo2} onClick={() => onBringIn(item.id)} />}
        <Key label="Remove" icon={Trash2} onClick={() => onRemove(item.id)} className="!bg-red-500/20 !text-red-300" />
      </div>
    </div>
  );
};

export default PieceBar;
