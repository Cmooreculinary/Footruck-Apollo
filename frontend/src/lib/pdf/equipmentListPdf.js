// The shopping list on paper.
import { createPdf } from "./base.js";
import { PRICE_NOTE } from "../../config/equipment.js";
import { dollars, missingMusts, rangeText, rowsOf, totalOf } from "../../components/showroom/list.mjs";

/** `options` go to createPdf; tests pass the fonts. */
export const buildEquipmentListPdf = async (list, options = {}) => {
  const doc = await createPdf({ title: "My equipment list", subtitle: "Food truck shopping list", ...options });
  doc.table({
    columns: [
      { header: "Item", width: 4.4 },
      { header: "How many", width: 1.3, align: "right" },
      { header: "Each", width: 1.3, align: "right" },
      { header: "Cost", width: 1.4, align: "right" },
    ],
    rows: rowsOf(list).map(({ item, quantity }) => [
      rangeText(item) ? `${item.name}\n(${rangeText(item)} each)` : item.name,
      String(quantity),
      dollars(item.price),
      dollars(item.price * quantity),
    ]),
    foot: [["Total", "", "", dollars(totalOf(list))]],
  });
  const missing = missingMusts(list);
  if (missing.length) {
    doc.section("Needed almost everywhere, not on this list yet");
    doc.list(missing.map((item) => `${item.name}, about ${dollars(item.price)}`));
  }
  doc.space().text(PRICE_NOTE, { size: 10 });
  return doc;
};

export const saveEquipmentListPdf = async (list) => (await buildEquipmentListPdf(list)).save("my-equipment-list");
