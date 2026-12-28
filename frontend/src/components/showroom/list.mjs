// The shopping list: [{ id, quantity }]. Saved as the scaled batch named "Equipment Build".
import { equipmentById, missingMusts as missingFrom } from "../../config/equipment.js";

export const EQUIPMENT_BUILD = "Equipment Build";
export const MAX_QUANTITY = 99;

const isVehicle = (id) => equipmentById(id)?.cat === "vehicles";
const clamp = (id, quantity) => (isVehicle(id) ? 1 : Math.min(MAX_QUANTITY, Math.max(1, Math.floor(Number(quantity)) || 1)));

/** A saved build as a list. Older builds have no quantity and may use older ids. */
export const fromBatch = (batch) => {
  const found = new Map();
  for (const saved of batch?.ingredients || []) {
    const id = equipmentById(saved.id)?.id;
    if (id) found.set(id, clamp(id, (found.get(id) || 0) + (Number(saved.quantity) || 1)));
  }
  return [...found].map(([id, quantity]) => ({ id, quantity }));
};

export const rowsOf = (list) => list.map(({ id, quantity }) => ({ item: equipmentById(id), quantity })).filter((row) => row.item);
export const totalOf = (list) => rowsOf(list).reduce((sum, { item, quantity }) => sum + item.price * quantity, 0);
export const piecesOf = (list) => rowsOf(list).reduce((sum, { quantity }) => sum + quantity, 0);
export const missingMusts = (list) => missingFrom(list.map((entry) => entry.id));

export const toBatch = (list) => ({
  recipe_name: EQUIPMENT_BUILD,
  target_servings: list.length,
  total_batch_cost: totalOf(list),
  cost_per_unit: 0,
  prep_time_hours: 0,
  ingredients: rowsOf(list).map(({ item, quantity }) => (
    { id: item.id, name: item.name, price: item.price, tier: item.tier, category: item.cat, quantity }
  )),
});

/** The vehicles that adding `id` would take off the list: there is room for one. */
export const swappedBy = (list, id) => (isVehicle(id) ? list.filter((entry) => entry.id !== id && isVehicle(entry.id)) : []);

export const addItem = (list, id) => {
  if (list.some((entry) => entry.id === id)) return list;
  const out = swappedBy(list, id);
  return [...list.filter((entry) => !out.includes(entry)), { id, quantity: 1 }];
};

/** Pieces on the kitchen's floor plan that this list does not have yet: { list, added }. */
export const withKitchen = (list, placed = []) => {
  const wanted = new Map();
  for (const { equipmentId } of placed) {
    const id = equipmentById(equipmentId)?.id;
    if (id) wanted.set(id, (wanted.get(id) || 0) + 1);
  }
  let next = list;
  let added = 0;
  for (const [id, count] of wanted) {
    const have = list.find((entry) => entry.id === id)?.quantity || 0;
    if (have >= count) continue;
    added += count - have;
    next = have ? setQuantity(next, id, count) : [...next, { id, quantity: clamp(id, count) }];
  }
  return { list: next, added };
};

export const removeItem = (list, id) => list.filter((entry) => entry.id !== id);
export const setQuantity = (list, id, quantity) => list.map((entry) => (entry.id === id ? { id, quantity: clamp(id, quantity) } : entry));

/** Undo: puts entries back where they were ([entry, position] pairs), keeping anything added since. */
export const restoreItems = (list, removed) => {
  const next = [...list];
  for (const [entry, position] of removed) {
    if (!next.some((other) => other.id === entry.id)) next.splice(Math.min(position, next.length), 0, entry);
  }
  return next;
};

export const dollars = (amount) => `$${Math.round(amount).toLocaleString("en-US")}`;

/** "most run $820 to $1,410", or "" when the listings hardly differ. */
export const rangeText = ({ price, low, high }) => (high - low >= price * 0.1 ? `most run ${dollars(low)} to ${dollars(high)}` : "");
