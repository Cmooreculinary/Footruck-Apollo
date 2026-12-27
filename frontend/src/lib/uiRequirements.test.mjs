import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const currentDirectory = dirname(fileURLToPath(import.meta.url));
const frontendRoot = join(currentDirectory, "..", "..");
const readSource = (...parts) => readFileSync(join(frontendRoot, ...parts), "utf8");

test("no screen sells or shows something that does not exist", () => {
  const paintShop = readSource("src", "pages", "PaintShop.jsx");
  const showroom = readSource("src", "pages", "TruckShowroom.jsx");
  const pricing = readSource("src", "pages", "PricingPage.jsx");

  assert.equal(/BETA|Share link copied/.test(paintShop), false);
  assert.equal(/\$\d|Showroom Pass|locked/.test(showroom), false);
  assert.equal(/\$[1-9]|price_cents:/.test(pricing), false, "Prices must come from the server.");
  assert.equal(/free trial|startTrial|createCheckout/i.test(pricing), false);
  assert.match(pricing, /cancelSubscription/);
});

test("the chef panel is labelled as simulated and never vouches for food safety", () => {
  const panel = readSource("src", "pages", "ChefPanel.jsx");
  assert.match(panel, /This panel is simulated/);
  assert.match(panel, /No real chefs take part/);
  assert.match(panel, /cannot tell you that food is safe/);
  assert.match(panel, /sent to Anthropic/);
});

test("no screen borrows the name of a trademarked cooking show", () => {
  const pages = join(frontendRoot, "src", "pages");
  for (const file of readdirSync(pages)) assert.doesNotMatch(readFileSync(join(pages, file), "utf8"), /iron chef/i, file);
});

test("the panel chefs are invented characters with an era no later than the 1980s", () => {
  const panel = readSource("src", "pages", "ChefPanel.jsx");
  const personas = readSource("src", "config", "panelPersonas.js");
  const eras = [...personas.matchAll(/style: "[^"]*?(\d{4})s/g)].map((match) => Number(match[1]));

  assert.match(panel, /three characters are invented/);
  assert.match(panel, /not by any one person/);
  assert.equal(eras.length, 3);
  assert.equal(eras.every((era) => era <= 1980), true);
});

test("Paint Shop offers 21 vehicles, each with a real local photo", () => {
  const paintShop = readSource("src", "pages", "PaintShop.jsx");
  const block = paintShop.match(/const TRUCK_MODELS = \{([\s\S]*?)\n\};/)?.[1] || "";
  const ids = [...block.matchAll(/\n\s+id:\s*"([^"]+)"/g)].map((match) => match[1]);
  const keys = [...block.matchAll(/\n  ([a-z0-9_]+): \{/g)].map((match) => match[1]);
  const photos = [...block.matchAll(/photo:\s*"([^"]+)"/g)].map((match) => match[1]);

  assert.equal(ids.length, 21);
  assert.deepEqual(ids, keys, "Each vehicle id must match its key.");
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(photos.length, ids.length);
  assert.equal(new Set(photos).size, photos.length, "No two vehicles may share a photo.");
  for (const photo of photos) {
    assert.equal(existsSync(join(frontendRoot, "public", photo)), true, `${photo} must exist.`);
  }
});

test("every vehicle can be shown in any paint color", () => {
  const paintShop = readSource("src", "pages", "PaintShop.jsx");
  const block = paintShop.match(/const TRUCK_MODELS = \{([\s\S]*?)\n\};/)?.[1] || "";
  const vehicles = [...block.matchAll(/id:\s*"([^"]+)"[\s\S]*?photo:\s*"([^"]+)"/g)];
  const webp = (...parts) => {
    const image = readFileSync(join(frontendRoot, "public", ...parts));
    const chunk = image.toString("ascii", 12, 16);
    if (chunk === "VP8X") {
      return { alpha: Boolean(image[20] & 0x10), size: [image.readUIntLE(24, 3) + 1, image.readUIntLE(27, 3) + 1] };
    }
    assert.equal(chunk, "VP8 ", `${parts.join("/")} has an unexpected WebP type.`);
    return { alpha: false, size: [image.readUInt16LE(26) & 0x3fff, image.readUInt16LE(28) & 0x3fff] };
  };

  assert.equal(vehicles.length, 21);
  for (const [, id, photo] of vehicles) {
    const layer = webp("trucks", "paint", `${id}.webp`);
    assert.equal(layer.alpha, true, `${id} paint layer needs transparency.`);
    assert.deepEqual(layer.size, webp(photo).size, `${id} paint layer must match its photo.`);
  }
  assert.equal(/not available yet|base white/.test(paintShop), false);
  assert.ok(paintShop.includes("<PaintedVehicle"));
});

test("Legacy Paint Shop is removed from source, routing, and sitemap", () => {
  const app = readSource("src", "App.jsx");
  const sitemap = readSource("public", "sitemap.xml");

  assert.equal(app.includes("TruckDesignStudio"), false);
  assert.equal(app.includes("Legacy Paint Shop"), false);
  assert.equal(app.includes('path="/truck-design"'), false);
  assert.equal(sitemap.includes("/truck-design"), false);
  assert.equal(existsSync(join(frontendRoot, "src", "pages", "TruckDesignStudio.jsx")), false);
});

test("Equipment Showroom has 76 unique, illustrated products and local chassis images", () => {
  const showroom = readSource("src", "pages", "KitchenOutfitter.jsx");
  const productLines = showroom.split("\n").filter((line) => line.includes("{ id:\""));
  const productIds = productLines.map((line) => line.match(/\{ id:\"([^\"]+)\"/)?.[1]).filter(Boolean);

  assert.equal(productIds.length, 76);
  assert.equal(new Set(productIds).size, productIds.length);
  assert.equal(productLines.every((line) => line.includes('type:"')), true);
  assert.equal(showroom.includes("placehold.co"), false);
  assert.equal(showroom.includes("Coming+Soon"), false);
  assert.match(showroom, /objectFit:\s*"contain"/);
  assert.match(showroom, /objectPosition:\s*"center"/);

  const imageBlock = showroom.match(/const PRODUCT_IMAGES = \{([\s\S]*?)\n\};/)?.[1] || "";
  const chassisPaths = [...imageBlock.matchAll(/\"ch-\d+\":\s*\"([^\"]+)\"/g)].map((match) => match[1]);
  assert.equal(chassisPaths.length, 6);
  assert.equal(chassisPaths.every((path) => existsSync(join(frontendRoot, "public", path))), true);
});

test("every local truck WebP has a complete image stream", () => {
  const trucksDirectory = join(frontendRoot, "public", "trucks");
  const webpPaths = readdirSync(trucksDirectory, { recursive: true })
    .filter((path) => path.endsWith(".webp"));

  assert.ok(webpPaths.length >= 8, "Expected the checked-in truck image set.");

  for (const relativePath of webpPaths) {
    const image = readFileSync(join(trucksDirectory, relativePath));
    assert.equal(image.subarray(0, 4).toString("ascii"), "RIFF", `${relativePath} must be a RIFF file.`);
    assert.equal(image.subarray(8, 12).toString("ascii"), "WEBP", `${relativePath} must be a WebP image.`);
    assert.equal(image.readUInt32LE(4) + 8, image.length, `${relativePath} contains a truncated WebP stream.`);
  }
});

test("Kitchen Builder renders diagrams and supports click-to-place selection", () => {
  const builder = readSource("src", "pages", "KitchenBuilder.jsx");

  assert.match(builder, /EquipmentPlanDiagram/);
  assert.match(builder, /handleQuickAdd/);
  assert.match(builder, /findFirstAvailablePosition/);
  assert.match(builder, /placementCollides/);
  assert.match(builder, /getEquipmentDimensions/);
});

test("Customer-facing name is Foodtruck Apollo and the old brand is gone", () => {
  const seo = readSource("src", "components", "SEO.jsx");
  const html = readSource("index.html");
  const walk = (dir) =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)],
    );
  const sources = walk(join(frontendRoot, "src")).filter((file) => /\.(jsx?|css)$/.test(file));

  assert.ok(html.includes("<title>Foodtruck Apollo"));
  assert.equal(seo.includes("foodtrucklaunchpad.com"), false);
  for (const file of sources) {
    assert.equal(/launch ?pad|FTLP/i.test(readFileSync(file, "utf8")), false, `${file} still uses the old name`);
  }
});

test("Deploy hosts are not hard-coded to Render and sitemap uses one domain", () => {
  const sitemap = readSource("public", "sitemap.xml");
  const robots = readSource("public", "robots.txt");

  assert.equal(/onrender/i.test(sitemap + robots), false);
  assert.ok(robots.includes("https://apollo.bcappz.com/sitemap.xml"));
  const hosts = new Set([...sitemap.matchAll(/<loc>(https:\/\/[^/]+)/g)].map((match) => match[1]));
  assert.deepEqual([...hosts], ["https://apollo.bcappz.com"]);
});

test("Help / Contact link reads VITE_SUPPORT_URL with a bcappz.com fallback, in the footer and on pricing", () => {
  const support = readSource("src", "components", "SupportLink.jsx");
  const landing = readSource("src", "pages", "LandingPage.jsx");
  const pricing = readSource("src", "pages", "PricingPage.jsx");

  assert.ok(support.includes("VITE_SUPPORT_URL"));
  assert.ok(support.includes("https://bcappz.com"));
  assert.ok(support.includes("Help / Contact"));
  assert.ok(landing.includes("<SupportLink"));
  assert.ok((pricing.match(/<SupportLink/g) || []).length >= 1);
});

test("Trench Design fonts and colors are in place; retired fonts and colors are removed", () => {
  const html = readSource("index.html");
  const tailwind = readSource("tailwind.config.js");
  const allCss = readSource("src", "index.css") + readSource("src", "App.css");

  for (const font of ["Bebas+Neue", "DM+Sans", "IBM+Plex+Mono"]) assert.ok(html.includes(font), font);
  for (const font of ["Outfit", "Manrope", "Oswald", "Space Grotesk", "Space+Grotesk"]) {
    assert.equal((html + tailwind + allCss).includes(font), false, `${font} must be removed`);
  }
  assert.ok(tailwind.includes("Bebas Neue") && tailwind.includes("DM Sans") && tailwind.includes("IBM Plex Mono"));
  assert.ok(allCss.includes("min-height: 44px"));

  const app = readSource("src", "App.jsx") + readSource("src", "pages", "LandingPage.jsx");
  assert.equal(/e8592f|0b0f17/i.test(app + allCss), false);
});

test("every chassis has one of the five vehicle categories and none is locked", () => {
  const paintShop = readSource("src", "pages", "PaintShop.jsx");
  const block = paintShop.match(/const TRUCK_MODELS = \{([\s\S]*?)\n\};/)?.[1] || "";
  const entries = [...block.matchAll(/\n  [a-z0-9_]+: \{([\s\S]*?)\n  \}/g)].map((match) => match[1]);
  const counts = {};

  assert.equal(entries.length, 21);
  for (const entry of entries) {
    const category = entry.match(/category:\s*"([^"]+)"/)?.[1];
    assert.ok(category, "Every vehicle must have a category.");
    counts[category] = (counts[category] || 0) + 1;
    assert.equal(/\blocked\b/.test(entry), false);
  }
  assert.deepEqual(counts, {
    "Trucks & Vans": 6,
    "Trailers": 5,
    "Carts & Trikes": 4,
    "Kiosks & Pods": 4,
    "Containers": 2,
  });
});

test("Paint Shop uses the tabbed VehiclePicker instead of the flat chassis grid", () => {
  const paintShop = readSource("src", "pages", "PaintShop.jsx");

  assert.ok(paintShop.includes('import VehiclePicker from "@/components/VehiclePicker";'));
  assert.ok(paintShop.includes("<VehiclePicker"));
  assert.equal(paintShop.includes("Truck Model Selector — Gallery"), false);
});

test("VehiclePicker uses brand font tokens, readable orange contrast, and tab roles", () => {
  const picker = readSource("src", "components", "VehiclePicker.jsx");
  const classStrings = picker.match(/"[^"\n]*"/g) || [];

  assert.equal(picker.includes("font-['"), false);
  assert.equal(
    classStrings.some((value) => value.includes("bg-[#EC5B13]") && value.includes("text-white")),
    false,
  );
  assert.ok(picker.includes('role="tablist"'));
});

test("planning screens show no invented results, approvals or records", () => {
  const invented = {
    "ScalingPrepCalculator.jsx": ["842.12", "Efficiency: 92%", "Live Inventory Sync", "x4.8", "added to your inventory"],
    "PaperTrailPermits.jsx": ["12/15/2024", "2/2 Complete", "1,240", "65%", "inspection has been scheduled"],
    "RecipeBuilder.jsx": ["Autosave Active", "Last saved: Just now", "const batchYield = 24"],
    "DayOneSimulator.jsx": ["1420.50", "by 40%", "07:12"],
    "CrewQuartersTraining.jsx": ["12 Signed", "8 Active", "googleusercontent", "completed: true,\n    image"],
    "DreamKitchen.jsx": ["analyze your culinary background", "Food Truck Founder", "© 2024"],
    "BreakEvenAnalyzer.jsx": ["JD\n", "projectedSales + 300"],
    "SignatureDishDeveloper.jsx": ["now live on your menu", "coming soon", "Untitled Dish"],
    "PricingPage.jsx": ["backed up regularly", "upgrade or downgrade your plan at any time"],
  };
  for (const [page, phrases] of Object.entries(invented)) {
    const source = readSource("src", "pages", page);
    for (const phrase of phrases) assert.equal(source.includes(phrase), false, `${page} still shows "${phrase}"`);
  }
});

test("a kitchen layout is saved as a layout and loaded back", () => {
  const builder = readSource("src", "pages", "KitchenBuilder.jsx");

  assert.equal(builder.includes("saveScaledBatch"), false);
  assert.match(builder, /saveKitchenLayout/);
  assert.match(builder, /getLatestKitchenLayout/);
});

test("resetting a design in the Paint Shop can be undone", () => {
  const paintShop = readSource("src", "pages", "PaintShop.jsx");
  assert.match(paintShop, /action: \{ label: "Undo", onClick: \(\) => setTruckState\(before\) \}/);
});

test("every style idea has its own paint color and carries it into the Paint Shop", () => {
  const showroom = readSource("src", "pages", "TruckShowroom.jsx");
  const paintShop = readSource("src", "pages", "PaintShop.jsx");
  const paints = [...showroom.matchAll(/\{ id: \d+,[^\n]*?paint: (\d+) \}/g)].map((match) => Number(match[1]));

  assert.equal(paints.length, 30);
  assert.equal(new Set(paints).size, 30, "No two ideas may share a color.");
  assert.equal(paints.every((paint) => paint >= 1 && paint <= 30), true);
  assert.ok(showroom.includes("<PaintedVehicle"));
  assert.match(showroom, /paintId: truck\.paint/);
  assert.match(paintShop, /const \{ truckModel, paintId \} = styleIdea\.current/);
  assert.match(paintShop, /styleIdea\.current = null/, "A style idea is applied once, not again on reload.");
});
