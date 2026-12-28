import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ZoomIn, ZoomOut } from "lucide-react";
import EquipmentPlanDiagram from "@/components/EquipmentPlanDiagram";
import { equipmentById } from "@/config/equipment";
import { isDrawn, moveTo, openings, rectFor, ridersOn, shortName, snapDrop } from "@/lib/kitchenGeometry.mjs";

const PAD = 3; // wall thickness around the floor
const BAND = 17; // room for the window and door names
const ZOOMS = 44;
const TAP = 44;
const SLOP = 8; // finger wobble that still counts as a tap

// Higher is nearer the top of the pile.
const RANK = { overhead: 0, low: 1, floor: 2, counter: 3 };
const LOOK = {
  floor: "bg-[#2f3e4f] border-slate-300",
  counter: "bg-[#5a2e14] border-[#F4793B]",
  low: "border-dashed border-cyan-300",
  overhead: "border-dashed border-white/80 bg-white/[0.07]",
};
const LAYER = { floor: 1, low: 2, counter: 3, overhead: 4 };

const clamp = (value, min, max) => Math.max(min, Math.min(value, max));
const overlap = (a, b) => (
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x))
  * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))
);
const contains = (box, p, grow = 0) => p.x >= box.x - grow && p.x <= box.x + box.w + grow && p.y >= box.y - grow && p.y <= box.y + box.h + grow;
const touchBox = ({ x, y, w, h }) => {
  const [width, height] = [Math.max(w, TAP), Math.max(h, TAP)];
  return { x: x - (width - w) / 2, y: y - (height - h) / 2, w: width, h: height };
};

/** Where each piece's name or number goes, keeping them apart and clear of pieces lying on top. */
const placeLabels = (boxes, floor) => {
  const placed = [];
  const labels = new Map();
  for (const piece of [...boxes].sort((a, b) => a.w * a.h - b.w * b.h)) {
    const name = shortName(piece.equipment);
    const wide = name.length * 6.8 + 8;
    const above = boxes.filter((other) => RANK[other.equipment.level] > RANK[piece.equipment.level]);
    const clash = (spot) => placed.reduce((sum, other) => sum + overlap(spot, other), 0);
    const cost = (spot) => clash(spot) * 10 + above.reduce((sum, other) => sum + overlap(spot, other), 0);
    const bestSpot = (w, h) => {
      const left = piece.x + 2;
      const right = piece.x + piece.w - w - 2;
      const top = piece.y + 2;
      const bottom = piece.y + piece.h - h - 2;
      const cx = piece.x + (piece.w - w) / 2;
      const cy = piece.y + (piece.h - h) / 2;
      // The last two are just outside, for tiny pieces stacked on each other.
      const spots = [[cx, cy], [left, bottom], [right, bottom], [left, top], [right, top], [cx, bottom], [cx, top], [left, cy], [right, cy], [cx, piece.y + piece.h], [cx, piece.y - h]]
        .map(([x, y]) => ({ x: clamp(x, 0, floor.w - w), y: clamp(y, 0, floor.h - h), w, h }));
      return spots.reduce((found, spot) => (cost(spot) < cost(found) ? spot : found), spots[0]);
    };
    const fits = wide <= piece.w - 2 && piece.h >= 18;
    let best = fits ? bestSpot(wide, 16) : null;
    // A name that would sit on another label gives way to the smaller number.
    const named = Boolean(best) && !clash(best);
    if (!named) best = bestSpot(piece.number > 9 ? 21 : 18, 18);
    placed.push(best);
    labels.set(piece.item.id, { ...best, text: named ? name : String(piece.number) });
  }
  return labels;
};

/** The piece a finger at p (floor pixels) means: its label, then what is on top there, then the nearest small one. */
const pickAt = (p, boxes, labels) => {
  const middle = (box) => Math.hypot(box.x + box.w / 2 - p.x, box.y + box.h / 2 - p.y);
  const labelled = boxes.filter((piece) => contains(labels.get(piece.item.id), p, 6))
    .sort((a, b) => middle(labels.get(a.item.id)) - middle(labels.get(b.item.id)));
  if (labelled.length) return { id: labelled[0].item.id, byLabel: true };
  const on = boxes.filter((piece) => contains(piece, p))
    .sort((a, b) => RANK[b.equipment.level] - RANK[a.equipment.level] || a.w * a.h - b.w * b.h);
  const near = on.length ? on : boxes.filter((piece) => contains(touchBox(piece), p)).sort((a, b) => middle(a) - middle(b));
  return { id: near[0]?.item.id ?? null, byLabel: false };
};

/**
 * The floor, drawn to scale. Drag a piece with a finger or mouse; tap it to pick or let go of it;
 * zoom with the buttons or two fingers, and drag the empty floor to look around while zoomed.
 */
const KitchenPlan = ({ kitchen, inside, numbers, selectedId, maxHeight, lookAt, onSelect, onDrop, onArrow, onRemove }) => {
  const outer = useRef(null);
  const view = useRef(null);
  const gesture = useRef(null);
  const fingers = useRef(new Map());
  const [room, setRoom] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [drag, setDrag] = useState(null);

  useLayoutEffect(() => {
    const element = outer.current;
    setRoom(element.clientWidth);
    const watch = new ResizeObserver(() => setRoom(element.clientWidth));
    watch.observe(element);
    return () => watch.disconnect();
  }, []);

  // Two fingers zoom the plan, not the page.
  useEffect(() => {
    const element = view.current;
    const hold = (event) => { if (event.touches.length > 1 && event.cancelable) event.preventDefault(); };
    element.addEventListener("touchstart", hold, { passive: false });
    element.addEventListener("touchmove", hold, { passive: false });
    return () => {
      element.removeEventListener("touchstart", hold);
      element.removeEventListener("touchmove", hold);
    };
  }, []);

  const band = inside ? BAND : PAD;
  const available = Math.max(0, room - ZOOMS);
  const fit = Math.max(0.1, Math.min((available - PAD * 2) / kitchen.width, (maxHeight - band * 2) / kitchen.depth));
  const most = Math.max(3, 6 / fit);
  const sizeAt = (z) => {
    const w = kitchen.width * fit * z + PAD * 2;
    const h = kitchen.depth * fit * z + band * 2;
    return { w, h, viewW: Math.min(w, available), viewH: Math.min(h, Math.max(maxHeight, kitchen.depth * fit + band * 2)) };
  };
  const keepIn = (next, z) => {
    const size = sizeAt(z);
    return { x: clamp(next.x, 0, size.w - size.viewW), y: clamp(next.y, 0, size.h - size.viewH) };
  };
  const scale = fit * zoom;
  const size = sizeAt(zoom);
  const shift = keepIn(pan, zoom);
  const floor = { w: kitchen.width * scale, h: kitchen.depth * scale };

  /** Zooms while the spot under `at` (pixels in the view) stays put. */
  const zoomTo = (next, at = { x: size.viewW / 2, y: size.viewH / 2 }, from = { zoom, pan: shift }) => {
    const z = clamp(next, 1, most);
    const ratio = z / from.zoom;
    setZoom(z);
    setPan(keepIn({ x: (from.pan.x + at.x - PAD) * ratio + PAD - at.x, y: (from.pan.y + at.y - band) * ratio + band - at.y }, z));
  };

  // A new truck starts fully in view; "Show me" slides to the piece.
  useEffect(() => { setZoom(1); setPan({ x: 0, y: 0 }); }, [kitchen.width, kitchen.depth]);
  useEffect(() => {
    const item = lookAt && kitchen.equipment.find((entry) => entry.id === lookAt.id);
    if (!item || !isDrawn(item)) return;
    const rect = rectFor(item);
    setPan(keepIn({ x: (rect.x + rect.width / 2) * scale - size.viewW / 2, y: (rect.y + rect.depth / 2) * scale - size.viewH / 2 }, zoom));
  }, [lookAt]);

  const moving = drag && kitchen.equipment.find((item) => item.id === drag.id);
  const movingIds = moving ? [moving, ...ridersOn(moving, kitchen.equipment)].map((item) => item.id) : [];
  const boxes = kitchen.equipment.filter(isDrawn).map((item) => {
    const rect = rectFor(item);
    const offset = movingIds.includes(item.id) ? { x: drag.x - moving.x, y: drag.y - moving.y } : { x: 0, y: 0 };
    return {
      item,
      equipment: equipmentById(item.equipmentId),
      rect,
      number: numbers.get(item.id),
      x: (rect.x + offset.x) * scale,
      y: (rect.y + offset.y) * scale,
      w: rect.width * scale,
      h: rect.depth * scale,
    };
  });
  const labels = placeLabels(boxes, floor);

  const inView = (event) => {
    const frame = view.current.getBoundingClientRect();
    return { x: event.clientX - frame.left, y: event.clientY - frame.top };
  };
  const onFloor = (at) => ({ x: at.x + shift.x - PAD, y: at.y + shift.y - band });
  const twoFingers = () => {
    const [a, b] = [...fingers.current.values()];
    return { gap: Math.hypot(a.x - b.x, a.y - b.y) || 1, middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
  };

  const down = (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const at = inView(event);
    fingers.current.set(event.pointerId, at);
    view.current.setPointerCapture(event.pointerId);
    if (fingers.current.size === 2) {
      setDrag(null);
      gesture.current = { mode: "pinch", ...twoFingers(), zoom, pan: shift };
      return;
    }
    if (fingers.current.size > 2) return;
    const p = onFloor(at);
    const hit = pickAt(p, boxes, labels);
    const picked = boxes.find((piece) => piece.item.id === selectedId);
    // The picked piece can be dragged from anywhere on it, even with others on top.
    const holding = picked && contains(touchBox(picked), p) && !(hit.byLabel && hit.id !== selectedId);
    gesture.current = { mode: "press", start: at, pan: shift, tap: hit.id, grab: holding ? selectedId : hit.id };
  };

  const move = (event) => {
    if (!fingers.current.has(event.pointerId)) return;
    const at = inView(event);
    fingers.current.set(event.pointerId, at);
    const now = gesture.current;
    if (!now) return;
    if (now.mode === "pinch") {
      if (fingers.current.size < 2) return;
      const { gap, middle } = twoFingers();
      const z = clamp(now.zoom * (gap / now.gap), 1, most);
      const ratio = z / now.zoom;
      setZoom(z);
      setPan(keepIn({
        x: (now.pan.x + now.middle.x - PAD) * ratio + PAD - middle.x,
        y: (now.pan.y + now.middle.y - band) * ratio + band - middle.y,
      }, z));
      return;
    }
    const [dx, dy] = [at.x - now.start.x, at.y - now.start.y];
    if (now.mode === "press") {
      if (Math.hypot(dx, dy) < SLOP) return;
      now.mode = now.grab ? "drag" : "pan";
    }
    if (now.mode === "pan") {
      setPan(keepIn({ x: now.pan.x - dx, y: now.pan.y - dy }, zoom));
      return;
    }
    const item = kitchen.equipment.find((entry) => entry.id === now.grab);
    const spot = snapDrop(item, item.x + dx / scale, item.y + dy / scale, kitchen.equipment.filter((entry) => !ridersOn(item, kitchen.equipment).includes(entry)), kitchen);
    now.spot = spot;
    setDrag({ id: item.id, ...spot, bad: Boolean(moveTo(kitchen.equipment, item.id, spot.x, spot.y, kitchen).reason) });
  };

  const up = (event) => {
    if (!fingers.current.delete(event.pointerId)) return;
    const now = gesture.current;
    if (!now) return;
    if (now.mode === "pinch") {
      // Wait for both fingers to lift, so the second one does not count as a tap.
      if (!fingers.current.size) gesture.current = null;
      return;
    }
    gesture.current = null;
    setDrag(null);
    if (event.type === "pointercancel") return;
    if (now.mode === "drag" && now.spot) onDrop(now.grab, now.spot.x, now.spot.y);
    else if (now.mode === "press") onSelect(now.tap === selectedId ? null : now.tap);
  };

  const keys = (event, id) => {
    const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (by) onArrow(id, by);
    else if (event.key === "Enter" || event.key === " ") onSelect(id === selectedId ? null : id);
    else if (event.key === "Delete" || event.key === "Backspace") {
      onRemove(id);
      view.current.focus({ preventScroll: true }); // the piece that had the focus is gone
    }
    else return;
    event.preventDefault();
  };

  const { window: serving, door } = openings(kitchen);
  const foot = Math.max(12 * scale, 8);

  return (
    <div ref={outer} className="flex w-full items-center">
      <div
        ref={view}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        tabIndex={-1} role="group" aria-label="Floor plan"
        className="relative mx-auto select-none overflow-hidden outline-none"
        style={{ width: size.viewW, height: size.viewH, touchAction: zoom > 1 ? "none" : "pan-y" }}
        data-testid="plan-view"
      >
        <div className="absolute" style={{ left: -shift.x, top: -shift.y, width: size.w, height: size.h }}>
          {inside && (
            <>
              <p className="pointer-events-none absolute top-0 whitespace-nowrap text-center text-xs font-bold leading-4 text-sky-300" style={{ left: PAD + (serving.x + serving.width / 2) * scale - 70, width: 140 }}>SERVING WINDOW</p>
              <p className="pointer-events-none absolute bottom-0 whitespace-nowrap text-center text-xs font-bold leading-4 text-amber-300" style={{ left: PAD + (door.x + door.width / 2) * scale - 30, width: 60 }}>DOOR</p>
            </>
          )}
          <div
            className="absolute border-slate-400 bg-[#141c24]"
            style={{
              left: 0, top: band - PAD, width: floor.w + PAD * 2, height: floor.h + PAD * 2, borderWidth: PAD,
              backgroundImage: "linear-gradient(rgba(255,255,255,0.07) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.07) 1px, transparent 1px)",
              backgroundSize: `${foot}px ${foot}px`,
            }}
          />
          {inside && (
            <>
              <div className="pointer-events-none absolute z-[6] bg-sky-400" style={{ left: PAD + serving.x * scale, width: serving.width * scale, top: band - PAD - 1, height: PAD + 1 }} />
              <div className="pointer-events-none absolute z-[6] bg-amber-400" style={{ left: PAD + door.x * scale, width: door.width * scale, top: band + floor.h, height: PAD + 1 }} />
            </>
          )}
          <div className="absolute" style={{ left: PAD, top: band, width: floor.w, height: floor.h }} data-testid="floor-plan" data-scale={scale}>
            {boxes.map(({ item, equipment, rect, number, x, y, w, h }) => {
              const picked = item.id === selectedId;
              const bad = drag?.bad && movingIds.includes(item.id);
              const hit = touchBox({ x: 0, y: 0, w, h });
              return (
                <div
                  key={item.id}
                  role="button"
                  data-drawn
                  tabIndex={0}
                  aria-pressed={picked}
                  aria-label={`${number}. ${equipment.name}, ${rect.width} by ${rect.depth} inches, ${rect.x} from the front, ${rect.y} from the window wall`}
                  onKeyDown={(event) => keys(event, item.id)}
                  onClick={(event) => { if (!event.detail) onSelect(picked ? null : item.id); }}
                  className="absolute outline-none focus-visible:ring-2 focus-visible:ring-white"
                  style={{ left: x, top: y, width: w, height: h, zIndex: picked ? 5 : LAYER[equipment.level] }}
                  data-testid={`placed-${item.equipmentId}`}
                >
                  {/* What a finger can grab, never smaller than 44px. Touching it does not scroll the page. */}
                  <span className="absolute" style={{ left: hit.x, top: hit.y, width: hit.w, height: hit.h, touchAction: "none" }} />
                  <span className={`pointer-events-none absolute inset-0 overflow-hidden rounded-[3px] border ${LOOK[equipment.level]} ${bad ? "!border-red-400 !bg-red-500/50" : ""}`} data-drawing>
                    {(equipment.level === "floor" || equipment.level === "counter") && !bad && <EquipmentPlanDiagram equipment={equipment} bare className="h-full w-full opacity-30" />}
                  </span>
                  {picked && <span className="pointer-events-none absolute -inset-[3px] rounded-md border-[3px] border-[#EC5B13] shadow-[0_0_0_1px_#fff]" />}
                </div>
              );
            })}
            {boxes.map(({ item }) => {
              const label = labels.get(item.id);
              return (
                <span
                  key={item.id}
                  aria-hidden="true"
                  className={`pointer-events-none absolute z-[7] flex items-center justify-center whitespace-nowrap rounded-full font-mono text-xs font-bold leading-none ${item.id === selectedId ? "bg-[#EC5B13] text-[#0D0D0D]" : "bg-[#0D0D0D]/85 text-white"}`}
                  style={{ left: label.x, top: label.y, width: label.w, height: label.h }}
                  data-testid={`label-${item.equipmentId}`}
                >
                  {label.text}
                </span>
              );
            })}
          </div>
        </div>
      </div>
      <div className="flex shrink-0 flex-col justify-center" style={{ width: ZOOMS }}>
        <button type="button" aria-label="Zoom in" disabled={zoom >= most} onClick={() => zoomTo(zoom * 1.4)} className="flex h-11 w-11 items-center justify-center rounded-lg text-zinc-200 hover:bg-white/10 disabled:opacity-40">
          <ZoomIn className="h-5 w-5" aria-hidden="true" />
        </button>
        <button type="button" aria-label="Zoom out" disabled={zoom <= 1} onClick={() => zoomTo(zoom / 1.4)} className="flex h-11 w-11 items-center justify-center rounded-lg text-zinc-200 hover:bg-white/10 disabled:opacity-40">
          <ZoomOut className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};

export default KitchenPlan;
