// Everything the Kitchen Builder knows about space: what may sit where, how pieces move, and what
// is wrong with a plan. All sizes are inches. x runs from front to back, y from the serving window
// wall (0) to the other wall. No screen code here.
import { EQUIPMENT, equipmentById, missingMusts } from "../config/equipment.js";
import { OLD_KITCHEN_SIZES, VEHICLE_SIZES, DEFAULT_VEHICLE } from "../config/vehicleSizes.js";

export const STEP = 6; // one arrow tap
export const WALKWAY = 30; // our planning number
export const STANDING = 24; // the least room to stand in front of a piece and open its door
const GRID = 3; // how finely new pieces look for a spot
const DOOR_DEPTH = 18;
const WINDOW_DEPTH = 24;
const ON_TOP = 0.7; // share of a piece that must rest on something to count as "on" or "under" it

export const normalizeRotation = (rotation = 0) => ((rotation % 360) + 360) % 360;

export const getEquipmentDimensions = (equipment, rotation = 0) => {
  const turned = normalizeRotation(rotation) % 180 === 90;
  return { width: turned ? equipment.d : equipment.w, depth: turned ? equipment.w : equipment.d };
};

export const rectFor = (item, at = item) => ({
  x: at.x,
  y: at.y,
  ...getEquipmentDimensions(equipmentById(item.equipmentId), at.rotation ?? item.rotation),
});

export const rectanglesOverlap = (a, b) => (
  a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.depth && a.y + a.depth > b.y
);
const sharedArea = (a, b) => (
  Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x))
  * Math.max(0, Math.min(a.y + a.depth, b.y + b.depth) - Math.max(a.y, b.y))
);
const covers = (outer, inner) => (
  outer.x <= inner.x && outer.y <= inner.y
  && outer.x + outer.width >= inner.x + inner.width && outer.y + outer.depth >= inner.y + inner.depth
);
const insideWalls = (rect, interior) => (
  rect.x >= 0 && rect.y >= 0 && rect.x + rect.width <= interior.width && rect.y + rect.depth <= interior.depth
);
const clampInto = (rect, interior) => ({
  ...rect,
  x: Math.max(0, Math.min(rect.x, interior.width - rect.width)),
  y: Math.max(0, Math.min(rect.y, interior.depth - rect.depth)),
});
export const fitsAtAll = (equipment, interior) => [0, 90].some((turn) => {
  const { width, depth } = getEquipmentDimensions(equipment, turn);
  return width <= interior.width && depth <= interior.depth;
});

/** Drawn on the floor plan: it takes a place inside the truck (or above it). */
export const isDrawn = (item) => {
  const equipment = equipmentById(item.equipmentId);
  return Boolean(equipment?.w) && equipment.level !== "off" && !item.place;
};

const SHORT_BY_ART = {
  griddle: "Griddle", charbroiler: "Grill", fryer: "Fryer", fryer2: "Fryers", burners2: "Burners", burners4: "Burners",
  burners6: "Range", wok: "Wok", potburner: "Pot", oven: "Oven", pizza: "Oven", conveyor: "Oven", microwave: "Micro", woodoven: "Oven",
  broiler: "Broiler", roller: "Hot dogs", fridge: "Fridge", fridge2: "Fridge", freezer: "Freezer", prep: "Prep",
  chefbase: "Base", display: "Case", cooler: "Drinks", ice: "Ice", icebin: "Ice", chiller: "Chiller", table: "Table",
  stand: "Stand", shelf: "Shelf", shelving: "Shelves", rack: "Rack", sink1: "Hand", sink3: "3 sinks", mopsink: "Mop",
  tank: "Tank", heater: "Heater", extinguisher: "Fire ext.", hood: "Hood", espresso: "Espresso", coffee: "Coffee",
  tea: "Tea", fountain: "Soda", blender: "Blender", softserve: "Ice cream", steam: "Steam", cabinet: "Warmer",
  drawer: "Drawer", lamp: "Lamp", register: "Register", rail: "Tickets", caddy: "Caddy", ac: "A/C", battery: "Battery",
  ricecooker: "Rice", panini: "Panini", waffle: "Waffles", gyro: "Gyro", mixer: "Mixer", slicer: "Slicer", processor: "Chopper",
  trashcan: "Trash", slush: "Slush", reachin: "Fridge",
};
export const shortName = (equipment) => {
  if (equipment.id === "range_4burner") return "Range";
  if (equipment.id === "reach_in_freezer") return "Freezer";
  if (equipment.tank) return equipment.tank === "fresh" ? "Fresh" : "Waste";
  return SHORT_BY_ART[equipment.art] || equipment.name.split(/[ ,]/)[0];
};
const theName = (item) => `the ${equipmentById(item.equipmentId).name}`;
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);

/** Why these two pieces cannot share the same spot, or null when they can. */
const clash = (a, b) => {
  const [ea, eb] = [equipmentById(a.equipmentId), equipmentById(b.equipmentId)];
  if (ea.level === eb.level) return `${capital(theName(b))} is already there.`;
  if (ea.level === "overhead" || eb.level === "overhead") return null;
  const floor = ea.level === "floor" ? ea : eb.level === "floor" ? eb : null;
  if (!floor) return null;
  const [floorItem, other] = floor === ea ? [a, eb] : [b, ea];
  if (other.level === "counter") {
    if (!floor.surface) return `Nothing can sit on ${theName(floorItem)}.`;
    if (floor.surface === "cool" && other.hood) return "Hot gear cannot sit on a fridge. Use a stand or table.";
  } else if (!floor.open) {
    return `There is no room under ${theName(floorItem)}.`;
  }
  return null;
};

/** Why `item` cannot be where `rect` says, or null when it can. `skip` holds ids to ignore. */
export const whyNot = (item, rect, items, interior, skip = [item.id]) => {
  if (!insideWalls(rect, interior)) return "That is past the wall.";
  for (const other of items) {
    if (skip.includes(other.id) || !isDrawn(other) || !rectanglesOverlap(rect, rectFor(other))) continue;
    const reason = clash(item, other);
    if (reason) return reason;
  }
  return null;
};
export const placementCollides = (item, rect, items, interior) => whyNot(item, rect, items, interior) !== null;

const accepts = (floor, counter) => floor.surface === "all" || (floor.surface === "cool" && !counter.hood);

/** How much of a counter or low piece rests on, or sits under, pieces made for it (0 to 1). */
const restingShare = (equipment, rect, items) => {
  const holds = (base) => base.level === "floor" && (equipment.level === "counter" ? accepts(base, equipment) : base.open);
  const shared = items.filter((item) => isDrawn(item) && holds(equipmentById(item.equipmentId)))
    .reduce((sum, item) => sum + sharedArea(rect, rectFor(item)), 0);
  return shared / (rect.width * rect.depth);
};
export const isSupported = (item, items) => restingShare(equipmentById(item.equipmentId), rectFor(item), items) >= ON_TOP;

/** The counter pieces standing on a floor piece. They travel with it. */
export const ridersOn = (item, items) => {
  const base = equipmentById(item.equipmentId);
  if (!isDrawn(item) || base.level !== "floor" || !base.surface) return [];
  const under = rectFor(item);
  return items.filter((other) => {
    if (!isDrawn(other) || equipmentById(other.equipmentId).level !== "counter") return false;
    const rect = rectFor(other);
    const x = rect.x + rect.width / 2;
    const y = rect.y + rect.depth / 2;
    return x > under.x && x < under.x + under.width && y > under.y && y < under.y + under.depth;
  });
};

/** The serving window (on the y = 0 wall) and the door (on the far wall, near the back). */
export const openings = (interior) => {
  const window = Math.max(0, Math.min(60, interior.width - 12));
  const door = Math.min(30, interior.width);
  return {
    window: { x: (interior.width - window) / 2, width: window },
    door: { x: Math.max(0, interior.width - door - 6), width: door },
  };
};
const doorZone = (interior) => ({ ...openings(interior).door, y: interior.depth - DOOR_DEPTH, depth: DOOR_DEPTH });
const windowZone = (interior) => ({ ...openings(interior).window, y: 0, depth: WINDOW_DEPTH });

/** Where a drag may land: whole inches, pulled flush to a wall or a neighbor within 3 inches. */
export const snapDrop = (item, x, y, items, interior) => {
  const { width, depth } = rectFor(item);
  const others = items.filter((other) => other.id !== item.id && isDrawn(other)).map((other) => rectFor(other));
  const pull = (value, size, max, edges) => {
    const wanted = Math.max(0, Math.min(Math.round(value), max - size));
    const near = [0, max - size, ...edges].filter((edge) => Math.abs(edge - wanted) <= 3 && edge >= 0 && edge <= max - size);
    return near.length ? near.sort((a, b) => Math.abs(a - wanted) - Math.abs(b - wanted))[0] : wanted;
  };
  return {
    x: pull(x, width, interior.width, others.flatMap((o) => [o.x, o.x + o.width, o.x - width, o.x + o.width - width])),
    y: pull(y, depth, interior.depth, others.flatMap((o) => [o.y, o.y + o.depth, o.y - depth, o.y + o.depth - depth])),
  };
};

/** Moves a piece (and what stands on it) to x, y. Returns { items } or { reason }. */
export const moveTo = (items, id, x, y, interior) => {
  const item = items.find((entry) => entry.id === id);
  const [dx, dy] = [x - item.x, y - item.y];
  const group = [item, ...ridersOn(item, items)];
  const ids = group.map((entry) => entry.id);
  for (const entry of group) {
    const rect = rectFor(entry, { x: entry.x + dx, y: entry.y + dy });
    const reason = whyNot(entry, rect, items, interior, ids);
    if (reason) return { reason };
  }
  return { items: items.map((entry) => (ids.includes(entry.id) ? { ...entry, x: entry.x + dx, y: entry.y + dy } : entry)) };
};

/** One arrow tap: up to 6 inches, stopping flush against whatever is there. */
export const nudge = (items, id, [dx, dy], interior) => {
  const item = items.find((entry) => entry.id === id);
  const rect = rectFor(item);
  const room = dx < 0 ? rect.x : dx > 0 ? interior.width - rect.x - rect.width : dy < 0 ? rect.y : interior.depth - rect.y - rect.depth;
  if (room <= 0) return { reason: "It is already against the wall." };
  let reason;
  for (let by = Math.min(STEP, room); by > 0; by = Math.ceil(by) - 1) {
    const moved = moveTo(items, id, item.x + dx * by, item.y + dy * by, interior);
    if (moved.items) return moved;
    reason = moved.reason;
  }
  return { reason };
};

const nearestSpot = (item, rect, items, interior, reach) => {
  const spots = [];
  for (let dx = -reach; dx <= reach; dx += GRID) {
    for (let dy = -reach; dy <= reach; dy += GRID) spots.push(clampInto({ ...rect, x: rect.x + dx, y: rect.y + dy }, interior));
  }
  const far = (spot) => Math.hypot(spot.x - rect.x, spot.y - rect.y);
  return spots.sort((a, b) => far(a) - far(b)).find((spot) => !whyNot(item, spot, items, interior));
};

/** Turns a piece a quarter turn about its middle, shifting it a little if it has to. */
export const turn = (items, id, interior) => {
  const item = items.find((entry) => entry.id === id);
  const before = rectFor(item);
  const rotation = normalizeRotation((item.rotation || 0) + 90);
  const { width, depth } = getEquipmentDimensions(equipmentById(item.equipmentId), rotation);
  if (width > interior.width || depth > interior.depth) {
    const [long, room, way] = width > interior.width
      ? [width, interior.width, "from front to back"] : [depth, interior.depth, "from side to side"];
    return { reason: `Too long to turn: ${long} in, and the truck is ${room} in ${way}.` };
  }
  const middle = clampInto({
    x: Math.round(before.x + (before.width - width) / 2), y: Math.round(before.y + (before.depth - depth) / 2), width, depth,
  }, interior);
  const spot = nearestSpot(item, middle, items, interior, 24);
  if (!spot) return { reason: "No room to turn it here. Move it to an open spot first." };
  return { items: items.map((entry) => (entry.id === id ? { ...entry, x: spot.x, y: spot.y, rotation } : entry)) };
};

const hoodRects = (items) => items.filter((item) => isDrawn(item) && equipmentById(item.equipmentId).vent).map((item) => rectFor(item));
const isHot = (equipment) => Boolean(equipment.hood);

/**
 * The best open spot for a new piece, { x, y, rotation }, or null when there is none. Among equally
 * good spots `lean` ({ far, x }) says which wall and which place along it to prefer.
 */
export const findFirstAvailablePosition = (item, items, interior, inside = true, lean = null) => {
  const equipment = equipmentById(item.equipmentId);
  const hoods = hoodRects(items);
  const hot = items.filter((other) => isDrawn(other) && isHot(equipmentById(other.equipmentId))).map((other) => rectFor(other));
  const others = items.filter(isDrawn).map((other) => rectFor(other));
  // A new piece on the floor should leave the walkway open, and room to stand at it and at the
  // pieces across from it, if any spot does.
  const walks = inside && (equipment.level === "floor" || equipment.level === "counter");
  const cutOff = walks ? unreachable(items, interior).length : 0;
  const leaves = (room) => {
    const before = crowded(items, interior, room).length;
    return (spot) => crowded([...items, { ...item, ...spot }], interior, room).length <= before;
  };
  for (const rotation of [0, 90]) {
    const { width, depth } = getEquipmentDimensions(equipment, rotation);
    if (width > interior.width || depth > interior.depth) continue;
    const along = (max, size, edges) => {
      const all = [max - size, ...edges];
      for (let value = 0; value <= max - size; value += GRID) all.push(value);
      return [...new Set(all.filter((value) => value >= 0 && value <= max - size))];
    };
    const xs = along(interior.width, width, others.flatMap((o) => [o.x, o.x + o.width, o.x - width]));
    const ys = along(interior.depth, depth, others.flatMap((o) => [o.y, o.y + o.depth - depth]));
    const spots = [];
    for (const y of ys) {
      for (const x of xs) {
        const rect = { x, y, width, depth };
        if (whyNot(item, rect, items, interior)) continue;
        const againstWall = y === 0 || y === interior.depth - depth;
        let score = againstWall ? 0 : 100;
        if (equipment.level === "overhead") {
          // A hood goes over the cooking; other hanging things stay out of its way.
          if (equipment.vent) score -= hot.reduce((sum, r) => sum + sharedArea(rect, r), 0) + 5000 * hot.filter((r) => covers(rect, r)).length;
        } else {
          if (inside && equipment.level !== "low" && rectanglesOverlap(rect, doorZone(interior))) score += 1000;
          if (inside && equipment.tall && rectanglesOverlap(rect, windowZone(interior))) score += 1000;
          if (equipment.level === "counter" || equipment.level === "low") {
            score += restingShare(equipment, rect, items) >= ON_TOP ? -500 : 500;
          }
          if (isHot(equipment) && hoods.some((hood) => covers(hood, rect))) score -= 200;
        }
        // Tall things start on the wall away from the window, the rest on the window wall.
        const { far, x: near } = lean || { far: equipment.tall, x: 0 };
        score += (far ? interior.depth - depth - y : y) / 1000 + Math.abs(x - near) / 100000;
        spots.push({ x, y, rotation, score });
      }
    }
    spots.sort((a, b) => a.score - b.score);
    const walkable = (spot) => unreachable([...items, { ...item, ...spot }], interior).length <= cutOff;
    // Off the wall, in the door or at the window is worse than close: those spots score 100 and up.
    const good = walks ? spots.filter((spot) => spot.score < spots[0].score + 100) : [];
    // When every spot is in someone's way: the one that leaves the most room to stand and walk.
    const squeeze = (spot) => {
      const next = [...items, { ...item, ...spot }];
      return crowded(next, interior).reduce((sum, { gap }) => sum + STANDING - gap, 0) + STANDING * unreachable(next, interior).length;
    };
    const leastTight = () => good.map((spot) => ({ spot, tight: squeeze(spot) })).sort((one, other) => one.tight - other.tight)[0]?.spot;
    const best = (walks && [WALKWAY, STANDING].map(leaves).map((roomy) => good.filter(roomy).slice(0, 80).find(walkable)).find(Boolean))
      || leastTight() || spots[0];
    if (best) return { x: best.x, y: best.y, rotation: best.rotation };
  }
  return null;
};

let added = 0;
/** Adds one piece. Returns { items, item, note }, or { reason } when there is no room, with the `item` if moving others could help. */
export const addPiece = (items, equipmentId, interior, inside = true) => {
  const equipment = equipmentById(equipmentId);
  added += 1;
  const item = { id: `${equipmentId}_${Date.now()}_${added}`, equipmentId, x: 0, y: 0, rotation: 0, place: null };
  const done = (entry, note = "") => ({ items: [...items, entry], item: entry, note });
  if (equipment.level === "off") return done(item, `Added the ${equipment.name}. It takes no floor space.`);
  const spot = findFirstAvailablePosition(item, items, interior, inside);
  if (spot) {
    const next = { ...item, ...spot };
    const tight = inside && (crowded([...items, next], interior).length > crowded(items, interior).length
      || unreachable([...items, next], interior).length > unreachable(items, interior).length);
    // In a narrow truck a deep piece is in the way even when it is the only one.
    const left = interior.depth - rectFor(next).depth;
    if (tight && left < WALKWAY) return done(next, `The ${equipment.name} leaves only ${left} in to walk past in a truck this narrow.`);
    return done(next, tight ? `There is no good spot left for the ${equipment.name}: it stands in the way here.` : "");
  }
  if (equipment.level === "low") return done({ ...item, place: "outside" }, `No room inside, so the ${equipment.name} is hung under the truck.`);
  if (!fitsAtAll(equipment, interior)) return { reason: `The ${equipment.name} is bigger than this truck.` };
  return { reason: `No open spot for the ${equipment.name}. Move or remove something first.`, item: { ...item, place: "aside" } };
};

/** Puts a set-aside or under-the-truck piece back inside. Returns { items } or { reason }. */
export const bringIn = (items, id, interior, inside = true) => {
  const item = items.find((entry) => entry.id === id);
  const equipment = equipmentById(item.equipmentId);
  const rest = items.filter((entry) => entry.id !== id);
  const spot = findFirstAvailablePosition(item, rest, interior, inside);
  if (!spot) return { reason: `There is still no open spot for the ${equipment.name}.` };
  return { items: items.map((entry) => (entry.id === id ? { ...entry, ...spot, place: null } : entry)) };
};

const LEVEL_ORDER = { floor: 0, counter: 1, low: 2, overhead: 3 };

/**
 * The same pieces in a different sized truck. Every piece is kept: it stays put, is slid in from the
 * wall, or is set aside. Pieces set aside earlier come back when there is room, to their old spot if it is free.
 */
export const fitToSize = (items, interior, inside = true) => {
  const settled = new Map();
  const placed = [];
  const order = items.filter((item) => {
    const equipment = equipmentById(item.equipmentId);
    return equipment?.w && equipment.level !== "off" && item.place !== "outside";
  }).sort((a, b) => Number(a.place === "aside") - Number(b.place === "aside")
    || LEVEL_ORDER[equipmentById(a.equipmentId).level] - LEVEL_ORDER[equipmentById(b.equipmentId).level]);
  for (const item of order) {
    const open = { ...item, place: null };
    const rect = rectFor(open);
    let spot = [rect, clampInto(rect, interior)].find((candidate) => !whyNot(open, candidate, placed, interior));
    if (!spot && item.place === "aside") spot = findFirstAvailablePosition(open, placed, interior, inside);
    const next = spot ? { ...open, x: spot.x, y: spot.y, rotation: spot.rotation ?? open.rotation } : { ...item, place: "aside" };
    if (spot) placed.push(next);
    settled.set(item.id, next);
  }
  return items.map((item) => settled.get(item.id) || item);
};

/** A saved layout as the screen's value. Old size names keep the size they were drawn at. */
export const fromLayout = (layout) => {
  const old = OLD_KITCHEN_SIZES[layout.truck_model];
  const vehicle = old?.vehicle || (VEHICLE_SIZES[layout.truck_model] ? layout.truck_model : DEFAULT_VEHICLE);
  const size = layout.interior || old || VEHICLE_SIZES[vehicle];
  const interior = { width: size.width, depth: size.depth };
  const equipment = (layout.equipment || []).map((item) => {
    const next = {
      id: item.id, equipmentId: item.equipmentId, x: item.x, y: item.y,
      rotation: normalizeRotation(item.rotation || 0), place: item.place || null,
    };
    if (!equipmentById(next.equipmentId) || !isDrawn(next)) return next;
    // Sizes on the list have grown since some kitchens were saved: nothing may poke through a wall.
    const rect = rectFor(next);
    if (rect.width > interior.width || rect.depth > interior.depth) return { ...next, place: "aside" };
    const { x, y } = clampInto(rect, interior);
    return { ...next, x, y };
  });
  return { vehicle, ...interior, equipment };
};

export const emptyKitchen = (vehicle) => {
  const id = VEHICLE_SIZES[vehicle] ? vehicle : DEFAULT_VEHICLE;
  const { width, depth } = VEHICLE_SIZES[id];
  return { vehicle: id, width, depth, equipment: [] };
};

/** 70 -> "5 ft 10 in". */
export const feetText = (inches) => {
  const total = Math.round(inches);
  const feet = Math.floor(total / 12);
  const rest = total % 12;
  return [feet ? `${feet} ft` : "", rest || !feet ? `${rest} in` : ""].filter(Boolean).join(" ");
};

/**
 * The pieces in the order they are numbered everywhere: on the floor plan, then under the truck,
 * then what takes no floor space. Set-aside pieces have no number.
 */
export const listPieces = (items) => {
  const known = items.filter((item) => equipmentById(item.equipmentId));
  const groups = {
    inside: known.filter(isDrawn),
    under: known.filter((item) => item.place === "outside"),
    noSpace: known.filter((item) => !item.place && !isDrawn(item)),
    aside: known.filter((item) => item.place === "aside"),
  };
  const numbers = new Map([...groups.inside, ...groups.under, ...groups.noSpace].map((item, index) => [item.id, index + 1]));
  return { ...groups, numbers };
};

/** What the pieces in the kitchen cost. Set-aside pieces are not counted. */
export const totalPrice = (items) => items.reduce((sum, item) => (
  item.place === "aside" ? sum : sum + (equipmentById(item.equipmentId)?.price || 0)
), 0);

// What a person has to walk around: things on the floor, tanks that are not under anything, and
// counter gear with nothing below it.
const obstacles = (items) => items.filter((item) => {
  if (!isDrawn(item)) return false;
  const { level } = equipmentById(item.equipmentId);
  return level === "floor" || (level !== "overhead" && !isSupported(item, items));
});

/** Share of the floor that something stands on, in percent. */
export const floorUse = (items, interior) => Math.round(100 * obstacles(items).reduce((sum, item) => {
  const rect = rectFor(item);
  return sum + rect.width * rect.depth;
}, 0) / (interior.width * interior.depth));

/** How far it is from one side of a piece to the next thing, and what that is (null for the wall). */
const roomBeside = (rect, axis, way, others, interior) => {
  const [start, size, across, span] = axis === "y" ? ["y", "depth", "x", "width"] : ["x", "width", "y", "depth"];
  const nearest = { gap: way < 0 ? rect[start] : interior[size] - rect[start] - rect[size], other: null };
  for (const { item, rect: o } of others) {
    const shared = Math.min(rect[across] + rect[span], o[across] + o[span]) - Math.max(rect[across], o[across]);
    const gap = way < 0 ? rect[start] - o[start] - o[size] : o[start] - rect[start] - rect[size];
    if (shared > 4 && gap >= 0 && gap < nearest.gap) Object.assign(nearest, { gap, other: item });
  }
  return nearest;
};

const NOBODY_STANDS_AT = new Set(["trashcan", "extinguisher", "shelving", "rack", "tank"]);
/**
 * Pieces nobody can stand at or open: less than `room` inches in front. A plan does not say which
 * long side is the front, so the side with more room counts. Returns [{ item, other, gap }].
 */
export const crowded = (items, interior, room = STANDING) => {
  const all = obstacles(items).map((item) => ({ item, rect: rectFor(item) }));
  return all.flatMap(({ item, rect }) => {
    const { level, art, w, d } = equipmentById(item.equipmentId);
    if (level !== "floor" || NOBODY_STANDS_AT.has(art)) return [];
    const turned = normalizeRotation(item.rotation) % 180 === 90;
    const others = all.filter((entry) => entry.item !== item);
    const best = [["y", -1], ["y", 1], ["x", -1], ["x", 1]]
      .filter(([axis]) => Math.abs(w - d) <= 3 || (axis === "x") === turned)
      .map(([axis, way]) => roomBeside(rect, axis, way, others, interior))
      .sort((a, b) => b.gap - a.gap)[0];
    return best.gap < room ? [{ item, other: best.other, gap: Math.floor(best.gap) }] : [];
  });
};

const isStation = (equipment) => isHot(equipment) || equipment.cat === "cooking" || equipment.id === "sink_hand" || equipment.id === "sink_3comp";

/** The cooking and sinks a person with a 30 inch wide path cannot walk up to from the door. */
export const unreachable = (items, interior) => {
  const columns = Math.floor(interior.width - WALKWAY) + 1;
  const rows = Math.floor(interior.depth - WALKWAY) + 1;
  if (columns < 1 || rows < 1) return [];
  const inTheWay = obstacles(items).map((item) => rectFor(item));
  // Every spot the corner of a 30 inch square can be: 1 means something is in it.
  const cells = new Uint8Array(columns * rows);
  for (const o of inTheWay) {
    for (let y = Math.max(0, Math.floor(o.y - WALKWAY) + 1); y < Math.min(rows, o.y + o.depth); y += 1) {
      for (let x = Math.max(0, Math.floor(o.x - WALKWAY) + 1); x < Math.min(columns, o.x + o.width); x += 1) cells[y * columns + x] = 1;
    }
  }
  const queue = [];
  const visit = (x, y) => {
    if (x < 0 || y < 0 || x >= columns || y >= rows || cells[y * columns + x]) return;
    cells[y * columns + x] = 2;
    queue.push([x, y]);
  };
  const { door } = openings(interior);
  for (let x = Math.round(door.x) - 6; x <= door.x + 6; x += 1) visit(Math.max(0, Math.min(x, columns - 1)), rows - 1);
  for (let next = 0; next < queue.length; next += 1) {
    const [x, y] = queue[next];
    visit(x + 1, y); visit(x - 1, y); visit(x, y + 1); visit(x, y - 1);
  }
  return items.filter((item) => {
    if (!isDrawn(item) || !isStation(equipmentById(item.equipmentId))) return false;
    const rect = rectFor(item);
    const reach = { x: rect.x - 6, y: rect.y - 6, width: rect.width + 12, depth: rect.depth + 12 };
    return !queue.some(([x, y]) => rectanglesOverlap(reach, { x, y, width: WALKWAY, depth: WALKWAY }));
  });
};

const overhang = (piece, hood) => Math.ceil(Math.max(
  hood.x - piece.x, piece.x + piece.width - hood.x - hood.width,
  hood.y - piece.y, piece.y + piece.depth - hood.y - hood.depth, 0,
));

/** Hot pieces that no one hood covers, with how far they stick out and what would fix it. */
export const findUncoveredHeat = (items) => {
  const hoods = hoodRects(items);
  const catalog = EQUIPMENT.filter((equipment) => equipment.vent).sort((a, b) => a.price - b.price);
  return items.filter((item) => isDrawn(item) && isHot(equipmentById(item.equipmentId))).flatMap((item) => {
    const rect = rectFor(item);
    if (hoods.some((hood) => covers(hood, rect))) return [];
    const nearest = [...hoods].sort((a, b) => sharedArea(b, rect) - sharedArea(a, rect))[0];
    const out = nearest && sharedArea(nearest, rect) > 0 ? overhang(rect, nearest) : null;
    const bigEnough = hoods.some((hood) => hood.width >= rect.width && hood.depth >= rect.depth);
    const suggestion = catalog.find((hood) => hood.w >= rect.width && hood.d >= rect.depth);
    return [{ item, out, bigEnough, suggestion }];
  });
};

const LITTLE_GREASE = new Set(["convection_half", "convection_full", "pizza_deck", "ck-9", "pot_burner_18"]);
const POWER = ["el-1", "el-2", "el-7", "el-8"];

/**
 * What we see on the plan, in plain sentences. level "fix" is a problem with what is there; "need"
 * is what almost every inspector asks for and is not there yet; "think" is worth a thought.
 * Each has a piece to show (pieceId), words that find one to add (find), or both. `add` names what to add.
 */
export const checkKitchen = (items, interior, inside = true) => {
  const checks = [];
  const fix = (id, text, more) => checks.push({ id, level: "fix", text, ...more });
  const think = (id, text, find) => checks.push({ id, level: "think", text, find });
  const here = items.filter((item) => item.place !== "aside" && equipmentById(item.equipmentId));
  const pieces = here.map((item) => equipmentById(item.equipmentId));
  const drawn = items.filter((item) => equipmentById(item.equipmentId) && isDrawn(item));
  const the = (item) => capital(theName(item));
  const has = (test) => pieces.some(test);

  // Set-aside pieces count as had: each has its own line below. Hand tools are not placed here.
  for (const equipment of missingMusts(items.map((item) => item.equipmentId)).filter((entry) => entry.level)) {
    const anySize = typeof equipment.must === "string";
    checks.push({
      id: `must-${equipment.id}`, level: "need",
      text: anySize ? `${capital(equipment.must)}, the size you need` : equipment.name,
      find: anySize ? equipment.must.replace(/^an? /, "") : equipment.name,
    });
  }

  // Fire codes that cover food trucks ask for one over cooking that makes grease (International Fire Code 319.4).
  // Ovens and stock pots alone may not need it, so for those it is only worth a thought.
  if (has(isHot) && !has((piece) => piece.fireSystem)) {
    checks.push({ id: "fire", level: has((piece) => isHot(piece) && !LITTLE_GREASE.has(piece.id)) ? "need" : "think", text: "A hood fire system, because you have hot cooking gear", find: "hood fire system" });
  }

  for (const item of items.filter((entry) => entry.place === "aside" && equipmentById(entry.equipmentId))) {
    const equipment = equipmentById(item.equipmentId);
    fix(`aside-${item.id}`, fitsAtAll(equipment, interior)
      ? `${the(item)} is set aside. It did not fit where it was.`
      : `${the(item)} is longer than this truck has room for (${equipment.w} × ${equipment.d} in).`, { pieceId: item.id });
  }

  // Kitchens saved before sizes changed can have pieces on top of each other.
  const overlapped = new Set();
  for (const item of drawn) {
    const reason = whyNot(item, rectFor(item), items, interior);
    if (reason && !overlapped.has(item.id)) {
      const other = drawn.find((entry) => entry.id !== item.id && rectanglesOverlap(rectFor(item), rectFor(entry)) && clash(item, entry));
      if (other) overlapped.add(other.id);
      fix(`overlap-${item.id}`, `${the(item)} overlaps ${other ? theName(other) : "another piece"}. Move one of them.`, { pieceId: item.id });
    }
  }

  if (inside) {
    const standing = drawn.filter((item) => {
      const { level } = equipmentById(item.equipmentId);
      return level === "floor" || (level === "counter" && !isSupported(item, items));
    });
    const atDoor = standing.find((item) => rectanglesOverlap(rectFor(item), doorZone(interior)));
    if (atDoor) fix("door", `The door is blocked by ${theName(atDoor)}.`, { pieceId: atDoor.id });
    for (const item of drawn.filter((entry) => equipmentById(entry.equipmentId).tall && rectanglesOverlap(rectFor(entry), windowZone(interior)))) {
      fix(`window-${item.id}`, `${the(item)} is tall and stands in front of the serving window.`, { pieceId: item.id });
    }
    const cutOff = atDoor ? [] : unreachable(items, interior);
    // Two pieces across from each other are one problem.
    const pairOf = ({ item, other }) => [item.id, other?.id].sort().join("|");
    const close = crowded(items, interior).filter((entry, index, all) => all.findIndex((first) => pairOf(first) === pairOf(entry)) === index);
    if (close.length > 3) fix("room-more", `${close.length - 3} more places have less than ${STANDING} in to stand. Take something out, or use a bigger truck.`);
    for (const { item, other, gap } of close.slice(0, 3)) {
      const across = other ? theName(other) : "the wall";
      fix(`room-${item.id}`, `${gap ? `Only ${gap} in` : "No room"} between ${theName(item)} and ${across}. Leave ${STANDING} in or more, so doors open and someone can stand there.`, { pieceId: item.id });
    }
    if (cutOff.length) {
      const more = cutOff.length > 1 ? ` and ${cutOff.length - 1} more` : "";
      fix("walkway", `No clear ${WALKWAY} inch walkway from the door to ${theName(cutOff[0])}${more}. That is our planning number; your inspector may want more.`, { pieceId: cutOff[0].id });
    }
  }

  for (const item of drawn) {
    if (equipmentById(item.equipmentId).level === "counter" && !isSupported(item, items)) {
      fix(`stand-${item.id}`, `${the(item)} needs a stand or table under it.`, { pieceId: item.id, find: "stand", add: "Add a stand" });
    }
  }

  for (const { item, out, bigEnough, suggestion } of findUncoveredHeat(items)) {
    const problem = out === null ? `${the(item)} has no hood over it.` : `${the(item)} sticks out ${out} in past the hood.`;
    let remedy = " No one hood on our list is big enough; ask a hood installer.";
    if (bigEnough) remedy = " Move the hood or this piece so it is fully underneath.";
    else if (suggestion) remedy = ` The ${suggestion.name} would cover it. Many rules want a hood to reach 6 in past the gear on each open side, so you may need a bigger one. Ask your hood installer.`;
    fix(`hood-${item.id}`, problem + remedy, { pieceId: item.id, ...(!bigEnough && suggestion && { find: suggestion.name, add: out === null ? "Add a hood" : "Add that hood" }) });
  }

  const gallons = (kind) => pieces.filter((piece) => piece.tank === kind).reduce((sum, piece) => sum + piece.gallons, 0);
  const [fresh, waste] = [gallons("fresh"), gallons("waste")];
  if (fresh && waste) {
    const sizes = `Your waste water tanks hold ${waste} gal and your fresh tanks ${fresh} gal.`;
    // Whole numbers, so that exactly 115% is not called too small.
    if (waste * 100 < fresh * 115) fix("waste", `${sizes} That is too small: plan on at least ${Math.ceil((fresh * 115) / 100)} gal of waste tank.`, { find: "waste water tank" });
    else if (waste * 100 < fresh * 150) think("waste", `${sizes} That is fine in most states, but too small for California (${Math.ceil((fresh * 150) / 100)} gal).`, "waste water tank");
  }

  if (!has((piece) => piece.cold)) think("cold", "Something to keep food cold.", "fridge");
  if (has((piece) => piece.needs?.includes("gas")) && !has((piece) => piece.art === "propane")) think("gas", "Propane tanks for your gas equipment.", "propane tank");
  if (!has((piece) => POWER.includes(piece.id))) think("power", "A way to make power: a generator, battery or plug-in inlet.", "generator");
  return checks;
};

/** Equipment prices are whole dollars: "$1,250". */
export const dollars = (amount) => `$${Math.round(amount).toLocaleString("en-US")}`;
