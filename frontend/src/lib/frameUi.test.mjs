import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { parseAst } from "rolldown/parseAst";
import { SECTIONS, TOOLS, sectionByPath, toolByPath } from "../config/tools.js";
import { planSteps, toolStates } from "./planSteps.mjs";

const src = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (...parts) => readFileSync(join(src, ...parts), "utf8");
const app = read("App.jsx");
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
  (entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]));
const WORKBENCHES = ["/paint-shop", "/kitchen-builder"];

const pageFor = (path) => {
  const component = app.match(new RegExp(`path="${path}" element=\\{<(\\w+)`))?.[1];
  assert.ok(component, `${path} has no route`);
  return read("pages", `${component}.jsx`);
};

test("every tool in the registry has a route and uses the shared frame under its registry name", () => {
  assert.equal(TOOLS.length, 16);
  assert.equal(new Set(TOOLS.map((tool) => tool.name)).size, TOOLS.length);
  for (const { path, name, section } of TOOLS) {
    assert.ok(SECTIONS.some((item) => item.id === section), `${name} is in no section`);
    const page = pageFor(path);
    assert.doesNotMatch(page, /<header\b|<footer\b/, `${name} still has its own header or footer`);
    if (WORKBENCHES.includes(path)) {
      assert.match(page, new RegExp(`<AppHeader\\s+title="${name}"\\s+actions=`), name);
      assert.ok(page.includes(`<SEO title="${name} - Foodtruck Apollo"`) || page.includes(`title="${name} - Foodtruck Apollo"`), `${name} tab title`);
    } else {
      const frames = page.match(/<PageShell\b[^>]*?path="[^"]*"[^>]*?>/g) || [];
      assert.ok(frames.length && frames.every((frame) => frame.includes(`path="${path}"`)), `${name} is not in PageShell`);
      assert.ok(frames.every((frame) => !/\bheading=/.test(frame)), `${name} overrides its heading`);
    }
  }
  const shell = read("components", "PageShell.jsx");
  assert.match(shell, /const name = tool\?\.name \|\| title;/);
  assert.match(shell, /<main\b/);
});

test("the four sections have screens, and a tool knows which one it is in", () => {
  assert.deepEqual(SECTIONS.map((section) => section.label), ["Build", "Menu", "Money", "Launch"]);
  for (const { id, path } of SECTIONS) assert.match(app, new RegExp(`path="${path}" element=\\{<SectionPage key="${id}" id="${id}"`));
  assert.equal(toolByPath("/paper-trail").name, "Permits");
  assert.equal(sectionByPath("/paper-trail").path, "/launch");
  assert.equal(sectionByPath("/menu").id, "menu");
  assert.equal(sectionByPath("/dashboard"), undefined);
});

test("Getting Started is gone and its old address goes to the home screen", () => {
  assert.match(app, /path="\/dream-kitchen" element=\{<Navigate to="\/dashboard" replace \/>\}/);
  assert.equal(existsSync(join(src, "pages", "DreamKitchen.jsx")), false);
  for (const file of walk(src).filter((name) => /\.(jsx?|mjs)$/.test(name) && !name.endsWith("App.jsx") && !name.endsWith(".test.mjs"))) {
    assert.equal(readFileSync(file, "utf8").includes("dream-kitchen"), false, file);
  }
  const sitemap = read("..", "public", "sitemap.xml");
  assert.equal(sitemap.includes("dream-kitchen"), false);
  for (const { path } of [...SECTIONS, ...TOOLS]) assert.ok(sitemap.includes(`foodtruckapollo.pages.dev${path}</loc>`), path);
});

// Words a person can read: text between tags, and any string with a space in it (ids and class hooks have none).
const readableText = (file) => {
  const found = [];
  const visit = (node) => {
    if (Array.isArray(node)) return node.forEach(visit);
    if (!node || typeof node !== "object" || node.type === "ImportDeclaration") return;
    if (node.type === "JSXText") found.push(node.value);
    if (node.type === "Literal" && typeof node.value === "string" && node.value.includes(" ")) found.push(node.value);
    if (node.type === "TemplateElement" && node.value.raw.includes(" ")) found.push(node.value.raw);
    if (node.type === "JSXAttribute" && /^(aria-label|title|alt|placeholder|label|heading|intro)$/.test(node.name?.name) && typeof node.value?.value === "string") found.push(node.value.value);
    Object.values(node).forEach(visit);
  };
  visit(parseAst(readFileSync(file, "utf8"), { lang: file.endsWith(".jsx") ? "jsx" : "js" }));
  return found;
};

test("no screen says Phase, Module or archetype", () => {
  const files = walk(src).filter((name) => /\.(jsx|js|mjs)$/.test(name) && !name.endsWith(".test.mjs"));
  assert.ok(files.length > 30);
  assert.ok(readableText(join(src, "pages", "Dashboard.jsx")).some((text) => text.includes("Your food truck plan")));
  for (const file of files) {
    for (const text of readableText(file)) assert.doesNotMatch(text, /\b(phase|module|archetype)s?\b/i, `${file}: ${text.trim()}`);
  }
});

test("the home screen puts saved work into a few words", () => {
  const summary = {
    design: { vehicle: "truck_01", paint_id: 2, name: "" },
    customers: { groups: ["corporate", "student"] },
    recipes: { count: 1, name: "Carnitas Tacos", cost_per_serving: 2.81 },
    break_even: { break_even_units: 620, operating_days: 20, net_profit: 900 },
    kitchen: { pieces: 12, cost: 14300 },
    permits: { total: 8, approved: 3, due_dates: ["2027-01-12"] },
    payroll: { weekly_cents: 184000, people: 3 },
    checklist: { done: ["paperwork", "costs", "spot", "social"], launch_date: "2027-01-26" },
  };
  const steps = planSteps(summary, "2026-12-27");
  assert.deepEqual(steps.map((step) => step.result), [
    "Fire Orange",
    "Office workers and students",
    "Carnitas Tacos, $2.81 a serving",
    "31 plates a day",
    "12 pieces, $14,300",
    "3 of 8 approved, next due Jan 12",
    "3 people, $1,840 a week",
    "4 of 14 done, opens in 30 days",
  ]);
  assert.deepEqual(steps.map((step) => step.done), [true, true, true, true, true, true, true, false]);
});

test("nothing saved, or a summary that could not be read, leaves every step open", () => {
  for (const summary of [null, undefined, {}, { design: null, break_even: null, permits: { total: 0, approved: 0, due_dates: [] } }]) {
    const steps = planSteps(summary, "2026-12-27");
    assert.equal(steps.length, 8);
    assert.equal(steps.some((step) => step.done || step.result), false);
  }
  assert.deepEqual(toolStates(null, "2026-12-27"), {});
});

test("a price that never breaks even is not a finished step, and late permits are called out", () => {
  const steps = planSteps({
    break_even: { break_even_units: null, operating_days: 20 },
    permits: { total: 2, approved: 0, due_dates: ["2026-12-01", "2027-03-01"] },
  }, "2026-12-27");
  assert.equal(steps[3].done, false);
  assert.match(steps[3].result, /does not cover/);
  assert.equal(steps[5].result, "0 of 2 approved, 1 past due");
});
