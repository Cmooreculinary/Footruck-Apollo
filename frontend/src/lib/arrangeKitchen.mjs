// "Arrange it for me": puts the same pieces down again in many ways and keeps the plan with the
// least wrong with it. It never hands back a plan that is worse than the one it was given.
import { equipmentById } from "../config/equipment.js";
import {
  STANDING, checkKitchen, crowded, findFirstAvailablePosition, findUncoveredHeat, isDrawn, unreachable,
} from "./kitchenGeometry.mjs";

// What moving pieces around can put right, and how bad each is. Things still to buy do not count.
const WEIGHT = { aside: 1000, overlap: 500, door: 100, window: 60, stand: 60 };
const NO_HOOD = 40;
const equipmentOf = (item) => equipmentById(item.equipmentId);
const has = (items, test) => items.some((item) => isDrawn(item) && test(equipmentOf(item)));

/** The checks that a new arrangement may settle. */
export const canArrange = (checks, items) => checks.some(({ level, id }) => {
  const kind = id.split("-")[0];
  if (level !== "fix") return false;
  if (kind === "hood") return has(items, ({ vent }) => vent);
  if (kind === "stand") return has(items, ({ surface }) => surface);
  return kind === "room" || kind === "walkway" || kind in WEIGHT;
});

/** How much is wrong that moving could put right. 0 is nothing. */
export const mess = (items, interior, inside = true) => {
  const table = has(items, ({ surface }) => surface);
  let sum = checkKitchen(items, interior, inside).reduce((total, { level, id }) => {
    const kind = id.split("-")[0];
    return level !== "fix" || (kind === "stand" && !table) ? total : total + (WEIGHT[kind] || 0);
  }, 0);
  if (has(items, ({ vent }) => vent)) sum += NO_HOOD * findUncoveredHeat(items).length;
  if (inside) {
    sum += crowded(items, interior).reduce((total, { gap }) => total + STANDING - gap, 0)
      + STANDING * unreachable(items, interior).length;
  }
  return sum;
};

const moves = (item) => Boolean(equipmentOf(item)?.w) && equipmentOf(item).level !== "off" && item.place !== "outside";
const breathe = () => new Promise((resolve) => { setTimeout(resolve, 0); });

/** Gives back the pieces, in the order they came in; the very same list when no way was better. */
export const arrangeKitchen = async (items, interior, inside = true, { time = 2000, tries = 3000, random = Math.random } = {}) => {
  const movable = items.filter(moves);
  const fixed = items.filter((item) => !moves(item));
  const inPlace = new Set(movable.filter((item) => !item.place).map(({ id }) => id));
  let best = { items: movable, mess: mess(items, interior, inside), given: true };

  const shuffled = (list) => list.map((item) => [random(), item]).sort((a, b) => a[0] - b[0]).map(([, item]) => item);
  // Counter gear looks for a table and tanks for a sink, so the floor comes first. The hood goes
  // either over the cooking that is there, or first, so that the cooking goes under it.
  const inTurn = (list, hoodFirst) => {
    const turn = (item) => ({ floor: 0, counter: 1, low: 2 })[equipmentOf(item).level] ?? (hoodFirst ? -1 : 3);
    return [...list].sort((a, b) => turn(a) - turn(b));
  };
  const putDown = (list, placed, lean) => list.reduce((now, item) => {
    const open = { ...item, place: null, rotation: 0 };
    const spot = findFirstAvailablePosition(open, now, interior, inside, lean());
    return [...now, spot ? { ...open, ...spot } : { ...item, place: "aside" }];
  }, placed);
  const anywhere = () => ({ far: random() < 0.5, x: random() * interior.width });
  const usual = () => null;
  const floorArea = (item) => equipmentOf(item).w * equipmentOf(item).d;

  const start = Date.now();
  let shown = start;
  for (let count = 0; count < tries && best.mess > 0 && Date.now() - start < time; count += 1) {
    const hoodFirst = random() < 0.5;
    let next;
    if (count === 0) {
      next = putDown(inTurn([...movable].sort((a, b) => floorArea(b) - floorArea(a)), false), [], usual);
    } else if (count < 6 || count % 3 === 0) {
      next = putDown(inTurn(shuffled(movable), hoodFirst), [], count % 2 ? anywhere : usual);
    } else {
      // Take two to five pieces out of the best plan so far and find them other places.
      const some = shuffled(best.items).slice(0, 2 + Math.floor(random() * 4));
      next = putDown(inTurn(some, hoodFirst), best.items.filter((item) => !some.includes(item)), random() < 0.7 ? anywhere : usual);
    }
    // Nothing that has its place is pushed out for something else.
    const wrong = next.some(({ id, place }) => place && inPlace.has(id)) ? Infinity : mess([...next, ...fixed], interior, inside);
    if (wrong < best.mess || (wrong === best.mess && !best.given)) best = { items: next, mess: wrong };
    if (Date.now() - shown > 40) { await breathe(); shown = Date.now(); }
  }
  if (best.given) return items;
  const placed = new Map(best.items.map((item) => [item.id, item]));
  return items.map((item) => placed.get(item.id) || item);
};
