// Reading and writing the numbers people type: "4,50", "$5,200", "1.234,50".

const TOO_BIG = 1e12;
const CURRENCY = /^[$€£¥₫₱₹₩]+|[$€£¥₫₱₹₩]+$/g;

const plain = (number) => number.toLocaleString("en-US", { maximumFractionDigits: 10 });
const groupsOfThree = (text, mark) => new RegExp(`^[1-9]\\d{0,2}(\\${mark}\\d{3})+$`).test(text);

/** Turns typed text (without sign or currency) into "1234.5" form, or null when it is not one clear number. */
const normalize = (body) => {
  // Spaces may only separate thousands: "1 234,50".
  let text = body;
  if (/\s/.test(text)) {
    if (!/^\d{1,3}(\s\d{3})+([.,]\d*)?$/.test(text)) return null;
    text = text.replace(/\s/g, "");
  }
  if (!/^[\d.,]+$/.test(text) || !/\d/.test(text)) return null;
  const commas = text.split(",").length - 1;
  const dots = text.split(".").length - 1;

  if (commas && dots) {
    // The mark that comes last is the decimal point; the other one separates thousands.
    const decimal = text.lastIndexOf(",") > text.lastIndexOf(".") ? "," : ".";
    const group = decimal === "," ? "." : ",";
    const parts = text.split(decimal);
    if (parts.length !== 2 || parts[1].includes(group) || !groupsOfThree(parts[0], group)) return null;
    return `${parts[0].split(group).join("")}.${parts[1]}`;
  }
  if (commas) {
    if (groupsOfThree(text, ",")) return text.split(",").join(""); // "1,234"
    return commas === 1 ? text.replace(",", ".") : null; // "4,50"
  }
  return dots > 1 ? null : text;
};

const FRACTIONS = { "½": "1/2", "⅓": "1/3", "⅔": "2/3", "¼": "1/4", "¾": "3/4", "⅛": "1/8", "⅜": "3/8", "⅝": "5/8", "⅞": "7/8" };
/** Cooks write "1/2", "1 1/2" and "1½". Null when the text is not one of those; "5/2" could be a date. */
const readFraction = (text) => {
  const spelled = text.replace(/[½⅓⅔¼¾⅛⅜⅝⅞]/, (mark) => ` ${FRACTIONS[mark]}`).replace("⁄", "/").trim();
  const [, whole = 0, top, bottom] = /^(?:(\d{1,6})[\s-]+)?(\d{1,3})\s*\/\s*(\d{1,3})$/.exec(spelled) || [];
  return Number(top) < Number(bottom) ? Number(whole) + Number(top) / Number(bottom) : null;
};

/**
 * Reads a typed amount. `value` is a number, or null when the box is empty or wrong.
 * `error` is a plain sentence, or null. An empty box is only an error when `required`.
 */
export const parseAmount = (input, { min, max, whole = false, required = false } = {}) => {
  const bad = (error) => ({ value: null, error });
  let text = String(input ?? "").trim();
  if (!text) return bad(required ? "Enter a number." : null);

  const notANumber = whole ? "Type a whole number, like 4." : "Type a number, like 4.50.";
  let negative = false;
  const takeMinus = () => {
    if (/^[-−–]/.test(text)) {
      negative = !negative;
      text = text.slice(1).trim();
    }
  };
  takeMinus();
  text = text.replace(CURRENCY, "").trim();
  if (!negative) takeMinus(); // "$-5"

  const normal = (whole ? null : readFraction(text)) ?? normalize(text);
  if (normal === null) return bad(notANumber);
  let value = Number(normal);
  if (!Number.isFinite(value) || value > TOO_BIG) return bad("That number is too big.");
  if (negative && value !== 0) value = -value;

  if (whole && !Number.isInteger(value)) return bad(notANumber);
  const low = min != null && value < min;
  const high = max != null && value > max;
  if (low || high) {
    if (min != null && max != null) return bad(`Use a number from ${plain(min)} to ${plain(max)}.`);
    return bad(low ? `Use ${plain(min)} or more.` : `Use ${plain(max)} or less.`);
  }
  return { value, error: null };
};

/** Money to the cent, half up (halves move away from zero). 1.005 → 1.01 */
export const moneyCents = (amount) => {
  // toPrecision first: 1.005 * 100 is 100.49999999999999 inside the computer.
  const cents = Math.round(Number((Math.abs(amount) * 100).toPrecision(15)));
  return amount < 0 && cents ? -cents : cents;
};

export const roundMoney = (amount) => moneyCents(amount) / 100;

const missing = (value) => value === null || value === undefined || value === "" || !Number.isFinite(Number(value));

/** "$1,234.50", "-$5.00", or "—" when there is no number. */
export const formatMoney = (value) => {
  if (missing(value)) return "—";
  const rounded = roundMoney(Number(value));
  const digits = Math.abs(rounded).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${rounded < 0 ? "-" : ""}$${digits}`;
};

/** "1,234.5", or "—". A small amount that is not zero never shows as "0". */
export const formatNumber = (value, { maximumFractionDigits = 2 } = {}) => {
  if (missing(value)) return "—";
  const number = Number(value) || 0; // turns -0 into 0
  const tiny = number !== 0 && Math.abs(number) < 0.5 / 10 ** maximumFractionDigits;
  return number.toLocaleString("en-US", tiny ? { maximumSignificantDigits: 2 } : { maximumFractionDigits });
};
