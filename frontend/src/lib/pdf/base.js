// Plain printable documents: white letter paper, black text, one column.
import { jsPDF } from "jspdf";

const FONT = "NotoSans";
const FILES = { regular: "/fonts/NotoSans-Regular.subset.ttf", bold: "/fonts/NotoSans-Bold.subset.ttf" };
const MARGIN = 54; // 0.75 inch, in points
const GAP = 12; // between table columns and between a key and its value

// Stand-ins for characters the font cannot draw.
const SWAPS = { "⁃": "-", "‣": "•", "⦁": "•", "➔": "→", "➜": "→", "➡": "→", "⬅": "←", "❌": "✗", "✅": "✓", "❤": "♥", "⭐": "★", "〜": "~", "～": "~", "、": ",", "。": "." };
// Emoji and invisible marks are simply left out.
const DROP = /[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\p{Cc}\p{Cf}\p{Variation_Selector}\u20E3]/u;

/** Makes text safe to draw: anything the font lacks is swapped, simplified, dropped or shown as "?". */
export const cleanText = (input, canDraw) => {
  const all = (text) => text !== "" && [...text].every((ch) => canDraw(ch.codePointAt(0)));
  let dropped = false;
  let out = "";
  for (const ch of String(input ?? "").normalize("NFC").replace(/\r\n?|\u2028|\u2029/g, "\n").replace(/\t/g, " ")) {
    if (ch === "\n") out += ch;
    else if (/[\u00AD\u200B-\u200F\u2060\uFEFF]/.test(ch)) continue;
    else if (all(ch)) out += ch;
    else if (SWAPS[ch] && all(SWAPS[ch])) out += SWAPS[ch];
    else if (DROP.test(ch)) dropped = true;
    else {
      const simple = ch.normalize("NFKD").replace(/\p{M}/gu, "");
      if (all(simple)) out += simple;
      else if (!/\p{M}/u.test(ch)) out += "?";
    }
  }
  return dropped ? out.replace(/ {2,}/g, " ").replace(/^ +| +$/gm, "") : out;
};

/** A file name every phone and computer accepts, always ending in ".pdf". */
export const safeFileName = (name, fallback = "document") => {
  const slug = String(name ?? "")
    .replace(/\.pdf$/i, "")
    .replace(/[đĐ]/g, "d")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 60)
    .replace(/^-+|-+$/g, "");
  const reserved = /^(con|prn|aux|nul|com\d|lpt\d)$/.test(slug);
  return `${!slug || reserved ? fallback : slug}.pdf`;
};

const toBase64 = (buffer) => {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
};

let fontRequest = null;
const loadFonts = () => {
  const one = async (url) => {
    const response = await fetch(url);
    // A missing file can come back as the app's own page, so check what arrived.
    if (!response.ok || /text\/html/.test(response.headers.get("content-type") || "")) throw new Error("Could not load the PDF font. Check your connection and try again.");
    return toBase64(await response.arrayBuffer());
  };
  fontRequest ??= Promise.all([one(FILES.regular), one(FILES.bold)])
    .then(([regular, bold]) => ({ regular, bold }))
    .catch((error) => {
      fontRequest = null; // let the next try fetch again
      throw error;
    });
  return fontRequest;
};

const longDate = (date) => (date instanceof Date ? date.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }) : String(date));

/**
 * Starts a document. Add content in reading order, then `save(name)`.
 * `fonts` ({ regular, bold } as base64) is only for tests; the app fetches them when first needed.
 */
export const createPdf = async ({ title, subtitle, date = new Date(), orientation = "portrait", footer = "Foodtruck Apollo", fonts } = {}) => {
  const files = fonts || (await loadFonts());
  const pdf = new jsPDF({ unit: "pt", format: "letter", orientation, compress: true, putOnlyUsedFonts: true });
  for (const [style, data] of [["normal", files.regular], ["bold", files.bold]]) {
    pdf.addFileToVFS(`${FONT}-${style}.ttf`, data);
    pdf.addFont(`${FONT}-${style}.ttf`, FONT, style, undefined, "Identity-H");
  }
  pdf.setFont(FONT, "normal");
  const glyphs = pdf.getFont().metadata.cmap.unicode.codeMap;
  const canDraw = (code) => Boolean(glyphs[code]);
  const clean = (text) => cleanText(text, canDraw);

  const width = pdf.internal.pageSize.getWidth();
  const height = pdf.internal.pageSize.getHeight();
  const inner = width - MARGIN * 2;
  const bottom = height - MARGIN - 20; // leaves room for the page number
  let y = MARGIN;

  const style = (size, bold = false, gray = 0) => pdf.setFont(FONT, bold ? "bold" : "normal").setFontSize(size).setTextColor(gray);
  const lineHeight = (size) => Math.round(size * 1.4);
  const newPage = () => {
    pdf.addPage();
    y = MARGIN;
  };
  const room = (needed) => {
    if (y + needed > bottom && y > MARGIN) newPage();
  };
  const wrap = (text, size, bold, maxWidth) => {
    style(size, bold);
    return clean(text).split("\n").flatMap((part) => (part ? pdf.splitTextToSize(part, maxWidth) : [""]));
  };
  const rule = (at, gray, weight = 0.6) => pdf.setDrawColor(gray).setLineWidth(weight).line(MARGIN, at, width - MARGIN, at);
  // Draws one line whose top is at `top`.
  const put = (line, x, top, size, align = "left") => pdf.text(line, x, top + size, { align });

  const paragraph = (text, { size = 11, bold = false, gray = 0, indent = 0, after = 6, bullet } = {}) => {
    const lines = wrap(text, size, bold, inner - indent);
    lines.forEach((line, index) => {
      room(lineHeight(size));
      style(size, bold, gray);
      if (bullet && index === 0) put(bullet, MARGIN + indent - 5 - pdf.getTextWidth(bullet), y, size); // lined up on the right: 9. 10.
      put(line, MARGIN + indent, y, size);
      y += lineHeight(size);
    });
    y += after;
  };

  paragraph(clean(title) || "Document", { size: 20, bold: true, after: 2 });
  if (subtitle) paragraph(subtitle, { size: 12, after: 2 });
  paragraph(longDate(date), { size: 10, gray: 90, after: 8 });
  rule(y, 0, 1.2);
  y += 14;

  let finished = false;
  const doc = {
    pdf,
    clean,

    section(heading) {
      if (y > MARGIN) y += 8;
      room(lineHeight(13) + 50); // never leave a heading alone at the foot of a page
      paragraph(heading, { size: 13, bold: true, after: 3 });
      rule(y, 170);
      y += 8;
      return doc;
    },

    text(text, options) {
      paragraph(text, options);
      return doc;
    },

    list(items, { numbered = false } = {}) {
      const indent = !numbered ? 14 : items.length > 9 ? 26 : 20; // room for "10."
      items.forEach((item, index) => paragraph(item, { indent, after: 3, bullet: numbered ? `${index + 1}.` : "•" }));
      y += 3;
      return doc;
    },

    keyValue(key, value, { bold = false } = {}) {
      const size = 11;
      const valueX = MARGIN + inner * 0.55;
      const keys = wrap(key, size, bold, inner * 0.55 - GAP);
      const values = wrap(value === null || value === undefined || value === "" ? "—" : value, size, true, inner * 0.45);
      const count = Math.max(keys.length, values.length);
      room(Math.min(count, 4) * lineHeight(size));
      for (let i = 0; i < count; i += 1) {
        room(lineHeight(size));
        style(size, bold);
        if (keys[i]) put(keys[i], MARGIN, y, size);
        style(size, true);
        if (values[i]) put(values[i], valueX, y, size);
        y += lineHeight(size);
      }
      y += 3;
      return doc;
    },

    /** columns: [{ header, width (share, default 1), align: "left" | "right" | "center" }]; rows and foot: arrays of cells. */
    table({ columns, rows, foot = [] }) {
      const size = 10;
      const step = lineHeight(size);
      const total = columns.reduce((sum, column) => sum + (column.width || 1), 0);
      let x = MARGIN;
      const cols = columns.map((column) => {
        const w = (inner * (column.width || 1)) / total;
        const col = { ...column, x, w };
        x += w;
        return col;
      });
      const cellsOf = (values, bold) => cols.map((col, i) => wrap(values[i] ?? "", size, bold, col.w - GAP));
      const tallest = (cells) => Math.max(1, ...cells.map((lines) => lines.length));
      const header = cellsOf(cols.map((col) => col.header ?? ""), true);
      const headerHeight = tallest(header) * step + 8;

      const draw = (cells, bold, from, count) => {
        style(size, bold);
        cols.forEach((col, i) => {
          const at = col.align === "right" ? col.x + col.w - GAP / 2 : col.align === "center" ? col.x + col.w / 2 : col.x + GAP / 2;
          cells[i].slice(from, from + count).forEach((line, n) => put(line, at, y + 3 + n * step, size, col.align || "left"));
        });
        y += count * step + 8;
      };
      const drawHeader = () => {
        pdf.setFillColor(235).rect(MARGIN, y, inner, headerHeight, "F");
        draw(header, true, 0, tallest(header));
      };
      const row = (values, bold) => {
        const cells = cellsOf(values, bold);
        const lines = tallest(cells);
        const space = bottom - MARGIN - headerHeight;
        // Move a row that fits on one page to the next page rather than cutting it in two.
        if (y + lines * step + 8 > bottom && lines * step + 8 <= space) {
          newPage();
          drawHeader();
        }
        for (let from = 0; from < lines; ) {
          let fits = Math.floor((bottom - y - 8) / step);
          if (fits < 1) {
            newPage();
            drawHeader();
            fits = Math.floor((bottom - y - 8) / step);
          }
          const count = Math.min(fits, lines - from);
          draw(cells, bold, from, count);
          from += count;
        }
        rule(y, 200, 0.5);
      };

      room(headerHeight + step + 8);
      drawHeader();
      rows.forEach((values) => row(values, false));
      foot.forEach((values) => row(values, true));
      y += 10;
      return doc;
    },

    /** A picture (data URL or canvas), scaled to fit the page width and `maxHeight` without stretching. */
    image(source, { maxHeight = 360 } = {}) {
      const { width: w, height: h } = pdf.getImageProperties(source);
      const scale = Math.min(inner / w, Math.min(maxHeight, bottom - MARGIN) / h);
      room(h * scale);
      pdf.addImage(source, MARGIN + (inner - w * scale) / 2, y, w * scale, h * scale);
      y += h * scale + 10;
      return doc;
    },

    space(points = 10) {
      y += points;
      return doc;
    },

    /** Adds page numbers and returns the jsPDF document (save() does this for you). */
    finish() {
      if (finished) return pdf;
      finished = true;
      const pages = pdf.getNumberOfPages();
      for (let page = 1; page <= pages; page += 1) {
        pdf.setPage(page);
        style(9, false, 90);
        if (footer) pdf.text(clean(footer), MARGIN, height - MARGIN);
        pdf.text(`Page ${page} of ${pages}`, width - MARGIN, height - MARGIN, { align: "right" });
      }
      return pdf;
    },

    save(filename = title) {
      const name = safeFileName(filename);
      doc.finish().save(name);
      return name;
    },
  };
  return doc;
};
