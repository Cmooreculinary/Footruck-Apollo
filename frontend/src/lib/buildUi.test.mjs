// Home page, Pricing, Chef Panel, Paint Shop extras and Style Ideas.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { fitWithin, logoType, LOGO_ACCEPT } from "./logoImage.js";
import { TRUCK_UPGRADES } from "../config/upgrades.js";

const source = (path) => readFileSync(fileURLToPath(new URL(`../${path}`, import.meta.url)), "utf8");

test("big logos are made smaller and small ones are left their size", () => {
  assert.deepEqual(fitWithin(4000, 3000), { width: 1000, height: 750 });
  assert.deepEqual(fitWithin(600, 1800), { width: 333, height: 1000 });
  assert.deepEqual(fitWithin(120, 80), { width: 120, height: 80 });
  assert.deepEqual(fitWithin(120, 80, 1000, true), { width: 1000, height: 667 }, "A drawing is drawn sharp.");
});

test("the logo box takes JPG, PNG, WebP and SVG and nothing else", () => {
  for (const [name, type] of [["a.jpg", "image/jpeg"], ["a.png", "image/png"], ["a.webp", "image/webp"], ["a.svg", "image/svg+xml"]]) {
    assert.equal(logoType({ name, type }), type);
    assert.equal(logoType({ name: name.toUpperCase(), type: "" }), type, "Some phones send no type.");
    assert.ok(LOGO_ACCEPT.includes(type));
  }
  assert.equal(logoType({ name: "menu.pdf", type: "application/pdf" }), null);
  assert.equal(logoType({ name: "photo.gif", type: "image/gif" }), null);
  assert.equal(logoType({ name: "notes", type: "" }), null);
});

test("the home page names tools and counts from the real lists", () => {
  const home = source("pages/LandingPage.jsx");
  for (const list of ["TOOLS", "SECTIONS", "VEHICLES.length", "PAINT_CATALOG.length"]) assert.ok(home.includes(list), list);
  assert.doesNotMatch(home, /14\+|Pro Tools|Save your progress|Empire|simulat/i);
  assert.match(home, /service\.accounts/);
});

test("every upgrade says what it needs before it is bought", () => {
  const needs = source("pages/PaintShop.jsx").match(/const NEEDS = \{([\s\S]*?)\n\};/)[1];
  for (const { id } of TRUCK_UPGRADES) assert.match(needs, new RegExp(`\\n  ${id}: "`), id);
});

test("the Paint Shop keeps unsaved designs and nothing says chassis or capital", () => {
  assert.match(source("pages/PaintShop.jsx"), /useSavedWork\(/);
  for (const file of ["pages/PaintShop.jsx", "pages/PricingPage.jsx", "components/VehiclePicker.jsx"]) {
    assert.doesNotMatch(source(file), /Chassis|simulated capital/, file);
  }
});

test("a closed chef panel says so and marks its sample as made up", () => {
  const panel = source("pages/ChefPanel.jsx");
  assert.match(panel, /The Chef Panel is not open yet/);
  assert.match(panel, /Made up to show what you get/);
});
