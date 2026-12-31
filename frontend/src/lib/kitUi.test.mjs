import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { cleanText, createPdf, safeFileName } from "./pdf/base.js";

const file = (path) => fileURLToPath(new URL(`../../${path}`, import.meta.url));
const source = (path) => readFileSync(file(path), "utf8");
const font = (name) => file(`public/fonts/NotoSans-${name}.subset.ttf`);
const fonts = { regular: readFileSync(font("Regular")).toString("base64"), bold: readFileSync(font("Bold")).toString("base64") };

test("the PDF font is small and ships with its license", () => {
  assert.ok(statSync(font("Regular")).size + statSync(font("Bold")).size < 300 * 1024);
  assert.match(source("public/fonts/LICENSE.txt"), /SIL OPEN FONT LICENSE/i);
});

test("both font weights draw what cooks type", async () => {
  const doc = await createPdf({ title: "Font check", fonts });
  const wanted = "Phở Gà Nước mắm ắằẳẵặ ếềểễệ đĐ ơƠ ưƯ Crème jalapeño ½⅓⅔¼¾⅛ 41°F ≤ ≥ ≈ ± × ÷ − – — ‘’“” … • → ← ✓ ☐ ☑ ★ € £ ₫ № ™";
  for (const style of ["normal", "bold"]) {
    doc.pdf.setFont("NotoSans", style);
    const glyphs = doc.pdf.getFont().metadata.cmap.unicode.codeMap;
    assert.deepEqual([...wanted].filter((ch) => !glyphs[ch.codePointAt(0)]), [], style);
  }
  assert.equal(doc.clean(wanted), wanted);
});

test("text the font cannot draw is swapped, dropped or marked, never garbled", () => {
  const latin = (code) => code < 0x250 || code === 0x2192;
  assert.equal(cleanText("Tacos 🌮 night", latin), "Tacos night");
  assert.equal(cleanText("Family 👨‍👩‍👧 pack 🇺🇸", latin), "Family pack");
  assert.equal(cleanText("寿司 roll", latin), "?? roll");
  assert.equal(cleanText("go ➡ here", latin), "go → here");
  assert.equal(cleanText("ﬁsh\u200Btaco\r\nline\ttwo", latin), "fishtaco\nline two");
  assert.equal(cleanText("e\u0301", latin), "é");
  assert.equal(cleanText("２５", latin), "25");
  assert.equal(cleanText(null, latin), "");
});

test("file names are safe", () => {
  assert.equal(safeFileName("Phở Gà / Đặc biệt?.pdf"), "pho-ga-dac-biet.pdf");
  assert.equal(safeFileName("  Mom's \"Best\" Chili  "), "moms-best-chili.pdf");
  assert.equal(safeFileName("../../etc/passwd"), "etc-passwd.pdf");
  assert.equal(safeFileName("寿司", "recipe"), "recipe.pdf");
  assert.equal(safeFileName("CON"), "document.pdf");
  assert.equal(safeFileName(""), "document.pdf");
  assert.ok(safeFileName("a".repeat(300)).length <= 64);
});

test("documents are letter size, break long tables, repeat headers and number pages", async () => {
  const doc = await createPdf({ title: "Prep sheet 🌮", subtitle: "Batch of 100", date: "December 27, 2026", fonts });
  const drawn = [];
  const write = doc.pdf.text.bind(doc.pdf);
  doc.pdf.text = (text, ...rest) => { drawn.push(String(text)); return write(text, ...rest); };
  doc.section("Ingredients")
    .keyValue("Servings", 100)
    .keyValue("Notes", null)
    .table({
      columns: [{ header: "Item", width: 3 }, { header: "Qty", align: "right" }],
      rows: [...Array.from({ length: 90 }, (_, i) => [`Row ${i + 1}`, i]), ["very long cell ".repeat(600), 1]],
      foot: [["Total", 90]],
    });
  const pdf = doc.finish();
  doc.finish();
  const pages = pdf.getNumberOfPages();
  assert.deepEqual([pdf.internal.pageSize.getWidth(), pdf.internal.pageSize.getHeight()].map(Math.round), [612, 792]);
  assert.ok(pages >= 3);
  assert.equal(drawn.filter((text) => text === "Item").length, pages, "one header on every page");
  assert.equal(drawn.filter((text) => /^Page \d+ of \d+$/.test(text)).length, pages);
  assert.ok(drawn.includes("—"));
  assert.ok(drawn.includes("Total"));
});

test("shared pieces keep their promises", () => {
  const field = source("src/components/NumberField.jsx");
  assert.match(field, /type="text"/);
  assert.match(field, /inputMode=\{whole \? "numeric" : "decimal"\}/);
  assert.match(source("src/components/Dialog.jsx"), /useBackToClose\(open, onClose\)/);
  assert.match(source("src/components/Dialog.jsx"), /showModal\(\)/);
  assert.match(source("src/lib/undoToast.js"), /duration: 8000/);
  assert.match(source("src/App.jsx"), /actionButtonStyle: \{[^}]*height: 44/);
  assert.match(source("src/components/Dialog.jsx"), /!m-auto/); // a page's spacing rules must not push it to the top
});

test("a pop-up's middle takes the height of what is in it, in WebKitGTK too", () => {
  // WebKitGTK 2.52 (Safari's engine built for Linux) gives "flex-1" (a 0% basis) no height in a pop-up sized by its content: the middle collapses and its words are cut off. An iPhone did not show it.
  const middle = source("src/components/Dialog.jsx").match(/<div className="([^"]*overflow-y-auto[^"]*)">\{children\}<\/div>/)[1].split(" ");
  assert.ok(middle.includes("flex-auto"));
  assert.ok(!middle.includes("flex-1"));
  assert.ok(middle.includes("min-h-0")); // a long one still scrolls between the title and the buttons
});
