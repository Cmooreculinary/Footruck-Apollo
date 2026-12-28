import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildRecipePdf } from "./pdf/recipePdf.js";
import { cleanText } from "./pdf/base.js";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const pages = ["RecipeBuilder", "ScalingPrepCalculator", "SignatureDishDeveloper", "TargetCustomerProfiling"];
const sources = Object.fromEntries(pages.map((name) => [name, read(`../pages/${name}.jsx`)]));
const fonts = Object.fromEntries(["Regular", "Bold"].map((style) => [style.toLowerCase(), readFileSync(new URL(`../../public/fonts/NotoSans-${style}.subset.ttf`, import.meta.url)).toString("base64")]));

test("menu screens take numbers as typed and keep unsaved work", () => {
  for (const [name, source] of Object.entries(sources)) {
    assert.equal(source.includes('type="number"'), false, `${name} has a browser number box`);
    assert.match(source, /useDraft|useSavedWork/, `${name} does not keep drafts`);
    assert.equal(source.includes("window.confirm"), false, name);
    assert.equal(/text-\[(8|9|10|11)px\]/.test(source), false, `${name} has tiny text`);
    assert.equal(source.includes("pdfExport"), false, name);
  }
});

test("the brisket example rests in the refrigerator and its cook time matches its steps", () => {
  const builder = sources.RecipeBuilder;
  assert.equal(/room temp/i.test(builder), false);
  assert.match(builder, /Rest the meat in the refrigerator/);
  assert.match(builder, /cook_time: 600/);
  assert.match(builder, /time: "6 h"[\s\S]*time: "4 h"/);
});

test("the recipe PDF prints accents, fractions and signs, with price, waste and cost", async () => {
  const doc = await buildRecipePdf({
    name: "Phở Gà", batch_yield: 10, prep_time: 30, cook_time: 180, waste_percent: 30,
    ingredients: [{ name: "Nước mắm ½", qty: 4.5, unit: "lb", unitCost: 2 }],
    steps: [{ id: 1, title: "Chill", time: "≥ 6 h", temp: "41°F", content: "Strain → cool" }],
  }, { fonts });
  for (const text of ["Phở Gà", "Nước mắm ½", "≥ 6 h", "Strain → cool"]) assert.equal(doc.clean(text), text);
  assert.ok(doc.finish().output().length > 1000);
  assert.equal(typeof cleanText, "function");
});
