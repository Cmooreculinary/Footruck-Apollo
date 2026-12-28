import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

// The script in index.html that tries again when one of the app's own files does not arrive.
const html = readFileSync(new URL("../../index.html", import.meta.url), "utf8");
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const OURS = { tagName: "SCRIPT", src: "https://apollo.test/assets/index-1.js" };

/** One page load with these missing files. Says how often it would load again, and what it shows. */
const load = (storage, ...missing) => {
  const on = {};
  const boot = { innerHTML: "Loading" };
  let again = 0;
  vm.runInNewContext(script, {
    addEventListener: (kind, handler) => { on[kind] = handler; },
    setTimeout: (action) => { action(); },
    location: { origin: "https://apollo.test", reload: () => { again += 1; } },
    document: { getElementById: () => boot },
    get sessionStorage() { return storage(); },
  });
  missing.forEach((target) => on.error({ target }));
  on.load();
  return { again, shows: boot.innerHTML };
};
const store = () => {
  const kept = new Map();
  return () => ({ getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, String(value)), removeItem: (key) => kept.delete(key) });
};

test("a missing file is asked for three more times, then the page says so", () => {
  const storage = store();
  for (let count = 0; count < 3; count += 1) assert.deepEqual(load(storage, OURS), { again: 1, shows: "Loading" });
  const last = load(storage, OURS);
  assert.equal(last.again, 0);
  assert.match(last.shows, /did not load[\s\S]*Try again/);
  assert.equal(load(storage, OURS).again, 1); // the button starts over
});

test("a load that worked starts the count over, and two missing files are one try", () => {
  const storage = store();
  assert.equal(load(storage, OURS, { tagName: "LINK", rel: "stylesheet", href: "https://apollo.test/assets/index-1.css" }).again, 1);
  assert.equal(load(storage).again, 0);
  assert.equal(storage().getItem("apollo.again"), null);
});

test("without a count that can be kept it never loads again by itself", () => {
  const full = () => ({ getItem: () => null, setItem: () => { throw new Error("QuotaExceededError"); }, removeItem: () => {} });
  const blocked = () => { throw new Error("SecurityError"); };
  for (const storage of [full, blocked]) {
    const page = load(storage, OURS);
    assert.equal(page.again, 0);
    assert.match(page.shows, /did not load/);
  }
});

test("files of other companies, pictures and errors in code are none of its business", () => {
  const others = [
    { tagName: "SCRIPT", src: "https://accounts.google.com/gsi/client" }, { tagName: "LINK", rel: "stylesheet", href: "https://other.test/a.css" },
    { tagName: "LINK", rel: "preload", href: "https://apollo.test/assets/font.woff2" }, { tagName: "IMG", src: "https://apollo.test/x.webp" }, { tagName: "SCRIPT", src: "" }, {}, null,
  ];
  assert.deepEqual(load(store(), ...others), { again: 0, shows: "Loading" });
});
