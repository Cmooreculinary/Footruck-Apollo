// Reads one row of break-even numbers from a spreadsheet (CSV) or JSON file.
const FIELDS = {
  fixed_expenses: { names: ["fixed_expenses", "fixed expenses"] },
  avg_menu_price: { names: ["avg_menu_price", "menu price"] },
  avg_cost_per_plate: { names: ["avg_cost_per_plate", "cost per plate"] },
  operating_days: { names: ["operating_days", "operating days"], whole: true, max: 31 },
  avg_customers_per_day: { names: ["avg_customers_per_day", "customers per day"], whole: true },
};
const NAME_COLUMNS = ["name", "scenario_name", "scenario name"];

// Values in quotes may contain commas, such as "4,500", and doubled quotes.
export const splitCsvLine = (line) => (
  [...`,${line}`.matchAll(/,(?:\s*"((?:[^"]|"")*)"\s*|([^,]*))/g)]
    .map(([, quoted, plain]) => (quoted === undefined ? plain.trim() : quoted.replaceAll('""', '"')))
);

const parseCsvRow = (text) => {
  const [header, values] = text.split(/\r?\n/).filter((line) => line.trim());
  if (!values) return {};
  const cells = splitCsvLine(values);
  return Object.fromEntries(splitCsvLine(header).map((name, index) => [name, cells[index]]));
};

const toNumber = (value) => {
  const text = String(value ?? "").replace(/[$,\s]/g, "");
  return text === "" ? NaN : Number(text);
};

export const readBreakEvenFile = (fileName, contents) => {
  const text = contents.replace(/^\uFEFF/, "");
  const parsed = fileName.toLowerCase().endsWith(".json") ? JSON.parse(text) : parseCsvRow(text);
  const source = (Array.isArray(parsed) ? parsed[0] : parsed) || {};
  const row = Object.fromEntries(Object.entries(source).map(([key, value]) => [key.trim().toLowerCase(), value]));

  const found = {};
  for (const [field, { names, whole, max = Infinity }] of Object.entries(FIELDS)) {
    const value = toNumber(row[names.find((name) => row[name] !== undefined)]);
    if (Number.isFinite(value) && value >= 0) found[field] = Math.min(max, whole ? Math.floor(value) : value);
  }
  if (!Object.keys(found).length) {
    throw new Error("No numbers were recognized. Use columns such as Fixed Expenses, Menu Price, and Cost Per Plate.");
  }
  const name = row[NAME_COLUMNS.find((column) => row[column])];
  return name ? { ...found, name: String(name) } : found;
};
