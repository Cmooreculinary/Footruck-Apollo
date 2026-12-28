// Reads break-even numbers from a spreadsheet (CSV) or JSON file, and says what it could not read.
import { BILLS, billsFromLines, isYearly } from "./breakEven.mjs";
import { parseAmount, roundMoney } from "./numbers.mjs";

const FIELDS = {
  price: { label: "Plate price", names: ["plate price", "menu price", "avg menu price", "average menu price", "price"], max: 10_000 },
  food: { label: "Food cost per plate", names: ["food cost per plate", "food cost", "food"], max: 10_000 },
  packaging: { label: "Packaging per plate", names: ["packaging per plate", "packaging"], max: 10_000 },
  fee: { label: "Card fee percent", names: ["card fee percent", "card fee", "card fee %"], max: 50 },
  plate: { label: "Total plate cost", names: ["cost per plate", "avg cost per plate", "plate cost"], max: 10_000 },
  days: { label: "Days open per month", names: ["days open per month", "operating days", "days open", "days"], min: 1, max: 31, whole: true },
  customers: { label: "Customers per day", names: ["customers per day", "avg customers per day", "customers"], max: 100_000, whole: true },
  total: { label: "Monthly bills total", names: ["monthly bills total", "fixed expenses", "fixed costs", "monthly bills", "total bills"], max: 10_000_000 },
};
const BILL_NAMES = {
  parking: ["commissary or parking", "commissary", "parking", "rent", "commissary rent"],
  insurance: ["insurance"],
  truck: ["truck payment", "loan payment", "truck loan"],
  crew: ["crew pay", "crew wages", "wages", "payroll", "labor"],
  fuel: ["fuel and propane", "fuel", "propane", "gas"],
  phone: ["phone and card reader", "phone", "card reader"],
  marketing: ["marketing", "advertising"],
  repairs: ["repairs to set aside", "repairs", "maintenance"],
  owner: ["your own pay", "owner pay", "my pay"],
  other: ["other"],
};
const PERMITS_A_YEAR = ["permits and licenses (a year)", "permits (a year)", "permits a year", "permits per year"];
const PERMITS_A_MONTH = ["permits and licenses (a month)", "permits (a month)", "permits a month", "permits per month"];
const NAME_COLUMNS = ["version name", "name", "scenario name"];
const BILL_MAX = 1_000_000;

// A wrong file can be one endless line.
const clip = (text, most) => (text.length > most ? `${text.slice(0, most)}…` : text);
const tidy = (text) => String(text ?? "").trim().toLowerCase().replace(/[_\s]+/g, " ").replace(/^avg\. /, "avg ");

// Values in quotes may contain the separator, such as "4,500", and doubled quotes.
export const splitCsvLine = (line, separator = ",") => {
  const cells = new RegExp(`${separator}(?:[ ]*"((?:[^"]|"")*)"[ ]*|([^${separator}]*))`, "g");
  return [...`${separator}${line}`.matchAll(cells)]
    .map(([, quoted, plain]) => (quoted === undefined ? plain.trim() : quoted.replaceAll('""', '"')));
};

// Every file becomes a list of [name, text] pairs.
const pairsFromCsv = (text, notes) => {
  const lines = text.split(/\r?\n/).filter((line) => line.replace(/[,;\t"\s]/g, ""));
  if (!lines.length) return [];
  const separator = lines[0].includes(";") ? ";" : lines[0].includes("\t") ? "\t" : ",";
  const rows = lines.map((line) => splitCsvLine(line, separator));
  const [first, second = ""] = rows[0];
  const listed = ["item", "what"].includes(tidy(first)) || ["amount", "value", "cost", ""].includes(tidy(second))
    || parseAmount(second).value !== null || parseAmount(second.replace(/%$/, "")).value !== null;
  if (listed) {
    const body = ["item", "what"].includes(tidy(first)) ? rows.slice(1) : rows;
    return body.map(([name, value = "", ...extra]) => (extra.some(Boolean)
      ? [name, [value, ...extra].join(separator), "The comma split this number. Put quotes around it, or leave the comma out."]
      : [name, value]));
  }
  if (rows.length > 2) notes.push({ what: `${rows.length - 2} more ${rows.length === 3 ? "row" : "rows"}`, text: "", why: "Only the first row of numbers is read." });
  if (rows.length < 2) return [];
  if (rows[1].length > rows[0].length) {
    notes.push({ what: "The row of numbers", text: clip(lines[1], 60), why: "It has more columns than the names above it. Put quotes around numbers with a comma, such as \"4,50\"." });
    return [];
  }
  return rows[0].map((name, index) => [name, rows[1][index] ?? ""]);
};

const pairsFromJson = (text) => {
  let parsed;
  try { parsed = JSON.parse(text); } catch { throw new Error("That file could not be read. Try the template file."); }
  const source = Array.isArray(parsed) ? parsed[0] : parsed;
  return source && typeof source === "object" ? Object.entries(source) : [];
};

/**
 * Returns { numbers, bills, name, read, skipped }. `numbers` and `bills` (yearly for permits) are
 * what "Use these" will put in; `read` and `skipped` are what to show first.
 */
export const readBreakEvenFile = (fileName, contents) => {
  const text = contents.replace(/^\uFEFF/, "");
  if (text.startsWith("PK")) throw new Error("That is an Excel file. In Excel, choose Save As, pick CSV, then choose that file.");
  const skipped = [];
  const pairs = /\.json$/i.test(fileName) ? pairsFromJson(text) : pairsFromCsv(text, skipped);

  const numbers = {};
  const bills = {};
  const read = [];
  let name = "";
  let ours = false; // at least one name from the template
  for (const [rawName, rawValue, problem] of pairs) {
    const key = tidy(rawName);
    const what = clip(String(rawName ?? "").trim(), 40) || "A line with no name";
    const shown = String(rawValue ?? "").trim();
    const skip = (why) => skipped.push({ what, text: clip(shown, 30), why });
    if (problem) { skip(problem); continue; }
    if (NAME_COLUMNS.includes(key)) {
      if (shown) { name = shown.slice(0, 60); read.push({ what: "Version name", value: name }); }
      continue;
    }
    const field = Object.keys(FIELDS).find((id) => FIELDS[id].names.includes(key));
    const yearly = PERMITS_A_YEAR.includes(key);
    const bill = yearly || PERMITS_A_MONTH.includes(key) ? "permits" : Object.keys(BILL_NAMES).find((id) => BILL_NAMES[id].includes(key));
    if (field || bill) ours = true;
    if (!field && !bill) {
      skip(/permit/.test(key) ? "Say whether this is a year or a month, such as \"Permits (a year)\"." : "We do not know this name. Type it in by hand if you need it.");
      continue;
    }
    if (!shown) { skip("Left blank."); continue; }
    const rules = field ? FIELDS[field] : { max: BILL_MAX };
    const { value, error } = parseAmount(field === "fee" ? shown.replace(/\s*%$/, "") : shown, { min: rules.min ?? 0, max: rules.max, whole: rules.whole });
    if (error) { skip(error); continue; }
    if (field) {
      if (field in numbers) { skip("This was already read above."); continue; }
      numbers[field] = value;
      read.push({ what: FIELDS[field].label, value: ["days", "customers"].includes(field) ? String(value) : field === "fee" ? `${value}%` : `$${value.toFixed(2)}` });
    } else {
      // Permits are kept by the year. Lines that mean the same bill add together.
      const kept = bill === "permits" && !yearly ? value * 12 : value;
      bills[bill] = roundMoney((bills[bill] ?? 0) + kept);
      const { label } = BILLS.find((item) => item.id === bill);
      read.push({ what: label, value: `$${value.toFixed(2)}${bill === "permits" ? (yearly ? " a year" : " a month") : " a month"}` });
    }
  }

  if ("plate" in numbers && "food" in numbers) {
    delete numbers.plate;
    const at = read.findIndex((line) => line.what === FIELDS.plate.label);
    read.splice(at, 1);
    skipped.push({ what: FIELDS.plate.label, text: "", why: "Food cost is used instead." });
  }
  if ("total" in numbers && Object.keys(bills).length) {
    delete numbers.total;
    read.splice(read.findIndex((line) => line.what === FIELDS.total.label), 1);
    skipped.push({ what: FIELDS.total.label, text: "", why: "The separate bills are used instead." });
  }
  if (pairs.length && !ours && !name) throw new Error("That does not look like our template, so nothing was read. Tap Get the template, fill it in, and bring that file in.");
  if (!read.length) {
    const why = skipped[0] ? ` ${skipped[0].what}: ${skipped[0].why}` : "";
    throw new Error(`Nothing in that file could be read.${why} Try the template file.`);
  }
  return { numbers, bills, name, read, skipped };
};

/** The screen's numbers with a file's numbers put in. Examples are cleared so none get mixed in. */
export const applyImport = (value, { numbers, bills }) => {
  const examples = value.examples ?? {};
  const next = { ...value, examples: {} };
  for (const key of ["price", "food", "packaging", "fee", "days", "customers", "total"]) {
    if (examples[key]) next[key] = null;
  }
  next.bills = value.bills.map((bill) => (examples[`bill:${bill.id}`] ? { ...bill, amount: null } : bill));
  const { plate, ...rest } = numbers;
  Object.assign(next, rest);
  if (plate !== undefined) Object.assign(next, { food: plate, packaging: null, fee: null });
  if ("total" in numbers) next.mode = "total";
  if (Object.keys(bills).length) {
    next.mode = "list";
    next.bills = next.bills.map((bill) => (bill.id in bills ? { ...bill, amount: bills[bill.id] } : bill));
  }
  return next;
};

export const templateCsv = () => [
  "Item,Amount",
  ...["price", "food", "packaging", "fee", "days", "customers"].map((key) => `${FIELDS[key].label},`),
  ...billsFromLines([]).map((bill) => `${isYearly(bill) ? `${bill.label} (a year)` : bill.label},`),
  "Version name,",
].join("\r\n") + "\r\n";
