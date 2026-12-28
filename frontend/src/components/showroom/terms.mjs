import { GLOSSARY } from "../../config/equipment.js";

const WRITTEN = { "Type I hood": /type i\b/i, "Make-up air": /make-up air/i };

/**
 * Trade words to explain for a piece: those on its card. With `all`, also those its store
 * listings are likely to use.
 */
export const termsFor = (item, all = false) => {
  const card = `${item.name} ${item.what}`;
  const text = all ? `${card} ${item.tip || ""}` : card;
  const listed = all ? [
    item.needs?.includes("gas") && "BTU",
    (item.hood || item.vent) && "Type I hood",
    item.cat === "vehicles" && "GVWR",
    ["cold", "prep", "water", "tools"].includes(item.cat) && "NSF",
  ] : [];
  return Object.keys(GLOSSARY).filter((term) => listed.includes(term) || (WRITTEN[term] || new RegExp(`\\b${term}\\b`, "i")).test(text));
};
