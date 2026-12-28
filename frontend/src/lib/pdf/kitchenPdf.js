// The printed kitchen plan: the floor drawn to scale, a numbered list with prices, and the checks.
import { createPdf } from "./base.js";
import { equipmentById, PRICE_NOTE } from "../../config/equipment.js";
import { checkKitchen, dollars, feetText, listPieces, openings, rectFor, shortName, totalPrice } from "../kitchenGeometry.mjs";

/** The floor plan as a picture: black on white, to scale, numbered like the list. */
export const drawPlan = (canvas, kitchen, inside) => {
  const scale = Math.min(1400 / kitchen.width, 900 / kitchen.depth);
  const pad = 14;
  const band = 52;
  canvas.width = Math.ceil(kitchen.width * scale) + pad * 2;
  canvas.height = Math.ceil(kitchen.depth * scale) + band * 2;
  const g = canvas.getContext("2d");
  g.fillStyle = "#fff";
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.translate(pad, band);
  const [width, depth] = [kitchen.width * scale, kitchen.depth * scale];
  g.strokeStyle = "#000";
  g.lineWidth = 7;
  g.strokeRect(-4, -4, width + 8, depth + 8);

  if (inside) {
    const { window: serving, door } = openings(kitchen);
    g.font = "bold 30px sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    for (const [opening, y, label, at] of [[serving, -4, "SERVING WINDOW", -30], [door, depth + 4, "DOOR", depth + 32]]) {
      g.strokeStyle = "#fff";
      g.lineWidth = 9;
      g.beginPath();
      g.moveTo(opening.x * scale, y);
      g.lineTo((opening.x + opening.width) * scale, y);
      g.stroke();
      g.fillStyle = "#000";
      g.fillText(label, (opening.x + opening.width / 2) * scale, at);
    }
  }

  const { inside: drawn, numbers } = listPieces(kitchen.equipment);
  const layer = { floor: 0, low: 1, counter: 2, overhead: 3 };
  const pieces = drawn.map((item) => ({ item, equipment: equipmentById(item.equipmentId), rect: rectFor(item) }))
    .sort((a, b) => layer[a.equipment.level] - layer[b.equipment.level]);
  for (const { equipment, rect } of pieces) {
    const box = [rect.x * scale, rect.y * scale, rect.width * scale, rect.depth * scale];
    if (equipment.level === "floor" || equipment.level === "counter") {
      g.fillStyle = equipment.level === "floor" ? "#e5e7eb" : "#fde3d3";
      g.fillRect(...box);
    }
    g.setLineDash(equipment.level === "low" || equipment.level === "overhead" ? [14, 9] : []);
    g.strokeStyle = "#111";
    g.lineWidth = 3;
    g.strokeRect(...box);
  }
  g.setLineDash([]);

  // Numbers go last so nothing covers them, each in the first free spot on its piece.
  const taken = [];
  const names = [];
  for (const { item, equipment, rect } of [...pieces].reverse()) {
    const [x, y, w, h] = [rect.x * scale, rect.y * scale, rect.width * scale, rect.depth * scale];
    const r = 22;
    const spots = [[x + w / 2, y + h / 2], [x + r, y + h - r], [x + w - r, y + h - r], [x + r, y + r], [x + w - r, y + r]]
      .map(([cx, cy]) => [Math.max(r, Math.min(cx, width - r)), Math.max(r, Math.min(cy, depth - r))]);
    const [cx, cy] = spots.find(([sx, sy]) => taken.every(([tx, ty]) => Math.hypot(sx - tx, sy - ty) > r * 2)) || spots[0];
    taken.push([cx, cy]);
    g.fillStyle = "#000";
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#fff";
    g.font = "bold 28px sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(String(numbers.get(item.id)), cx, cy + 1);
    if (cx === x + w / 2 && h > 100) names.push({ text: shortName(equipment), x: cx, y: cy + r + 16, room: w - 12 });
  }
  // Names where there is plenty of room, never over a number or another name.
  const written = taken.map(([cx, cy]) => [cx - 23, cy - 23, cx + 23, cy + 23]);
  g.font = "24px sans-serif";
  g.fillStyle = "#000";
  for (const { text, x, y, room } of names) {
    const half = g.measureText(text).width / 2;
    const box = [x - half - 3, y - 13, x + half + 3, y + 13];
    if (half * 2 >= room || written.some((other) => box[0] < other[2] && box[2] > other[0] && box[1] < other[3] && box[3] > other[1])) continue;
    g.fillText(text, x, y);
    written.push(box);
  }
  return canvas;
};

/** Builds the document. `picture` is the drawn plan (canvas or data URL); `fonts` is only for tests. */
export const buildKitchenPdf = async ({ kitchen, vehicleName, truckName, inside, picture, fonts }) => {
  const size = `${feetText(kitchen.width)} × ${feetText(kitchen.depth)} inside`;
  const doc = await createPdf({
    title: truckName ? `${truckName}: kitchen plan` : "Kitchen plan",
    subtitle: `${vehicleName} · ${size} (length × width)`,
    fonts,
  });
  if (picture) doc.image(picture, { maxHeight: 300 });
  doc.text("Planning estimate, not a quote. Measure your own truck before you buy or build.", { size: 10, gray: 90 });

  const list = listPieces(kitchen.equipment);
  const row = (item, note = "") => {
    const equipment = equipmentById(item.equipmentId);
    const sizes = equipment.w ? `${equipment.w} × ${equipment.d} in` : "No floor space";
    return [list.numbers.get(item.id) ?? "–", `${equipment.name}${note}`, sizes, dollars(equipment.price)];
  };
  const rows = [
    ...list.inside.map((item) => row(item)),
    ...list.under.map((item) => row(item, " (under the truck)")),
    ...list.noSpace.map((item) => row(item)),
  ];
  doc.section("What is on the truck");
  if (rows.length) {
    doc.table({
      columns: [{ header: "No.", width: 0.6 }, { header: "Piece", width: 5 }, { header: "Size", width: 2 }, { header: "Price", width: 1.5, align: "right" }],
      rows,
      foot: [["", "Total", "", dollars(totalPrice(kitchen.equipment))]],
    });
  } else doc.text("Nothing yet.");
  if (list.aside.length) {
    doc.text(`Set aside because they do not fit (not in the total): ${list.aside.map((item) => equipmentById(item.equipmentId).name).join("; ")}.`);
  }
  doc.text(PRICE_NOTE, { size: 9, gray: 90 });

  const checks = checkKitchen(kitchen.equipment, kitchen, inside);
  const texts = (level) => checks.filter((check) => check.level === level).map((check) => check.text);
  doc.section("To fix");
  if (texts("fix").length) doc.list(texts("fix"));
  else doc.text("Nothing on our list of checks.");
  for (const [level, title] of [["need", "Still to add (almost every inspector asks for these)"], ["think", "Worth a thought"]]) {
    if (texts(level).length) doc.section(title).list(texts(level));
  }
  doc.text("Not checked: gas, power, weight and your local rules.", { size: 10, gray: 90 });
  return doc;
};

export const exportKitchenPdf = async (plan) => {
  const picture = drawPlan(document.createElement("canvas"), plan.kitchen, plan.inside);
  const doc = await buildKitchenPdf({ ...plan, picture });
  return doc.save(`${plan.truckName || plan.vehicleName} kitchen plan`);
};
