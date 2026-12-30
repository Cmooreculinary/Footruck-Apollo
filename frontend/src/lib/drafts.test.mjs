import test from "node:test";
import assert from "node:assert/strict";
import { createDrafts, DRAFT_FAILED, draftPaths, same } from "./drafts.mjs";
import { memoryStorage } from "./testStorage.mjs";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const make = (delay = 20) => {
  const storage = memoryStorage();
  return { storage, drafts: createDrafts(() => storage, delay) };
};

test("a change is kept shortly after, even while typing goes on, and flush keeps it now", async () => {
  const { storage, drafts } = make(30);
  drafts.write("device", "break-even", { a: 1 });
  assert.equal(storage.length, 0);
  await wait(20);
  drafts.write("device", "break-even", { a: 2 });
  await wait(20);
  assert.equal(storage.length, 1, "Typing does not put the save off.");
  drafts.write("device", "break-even", { a: 3 });
  drafts.flush();
  assert.deepEqual(drafts.read("device", "break-even"), { a: 3 });
});

test("each person has their own drafts, and clearing one cancels what was on its way", async () => {
  const { drafts, storage } = make();
  drafts.write("user_a", "dish", "A");
  drafts.write("user_b", "dish", "B");
  drafts.clear("user_a");
  await wait(40);
  assert.deepEqual(drafts.unsaved("user_a"), []);
  assert.equal(drafts.read("user_b", "dish"), "B");
  assert.equal(storage.length, 1);
});

test("signing in takes the signed-out drafts along, and the newer one wins", async () => {
  const { drafts } = make();
  drafts.write("user_a", "dish", "older");
  drafts.write("user_a", "recipe", "kept");
  drafts.flush();
  await wait(5);
  drafts.write("device", "dish", "newer");
  drafts.write("device", "payroll:t2", "moved");
  drafts.move("device", "user_a");
  assert.equal(drafts.read("user_a", "dish"), "newer");
  assert.equal(drafts.read("user_a", "recipe"), "kept");
  assert.equal(drafts.read("user_a", "payroll:t2"), "moved");
  assert.deepEqual(drafts.unsaved("device"), []);
});

test("a browser that cannot keep a draft says so, and the draft lives as long as the page", () => {
  const drafts = createDrafts(() => { throw new Error("blocked"); }, 5);
  let told = "";
  drafts.write("device", "x", 1, (message) => { told = message; }, "v1");
  drafts.flush();
  assert.equal(told, DRAFT_FAILED);
  assert.equal(drafts.read("device", "x"), 1);
  assert.equal(drafts.base("device", "x"), "v1");
  assert.deepEqual(drafts.unsaved("device"), ["x"]);
  assert.equal(drafts.atRisk(), true); // closing the page would lose it
  drafts.move("device", "user_a"); // signing in
  assert.equal(drafts.read("user_a", "x"), 1);
  assert.deepEqual(drafts.unsaved("device"), []);
  drafts.clear("user_a");
  assert.equal(drafts.read("user_a", "x"), undefined);
  drafts.write("device", "recipe-open", "tacos"); // only a remembered choice
  assert.equal(drafts.atRisk(), false);
});

// A browser whose storage is full: what is there can be read and removed, nothing can be added.
const crowded = () => {
  const storage = memoryStorage();
  const state = { full: false };
  const drafts = createDrafts(() => ({
    getItem: (key) => storage.getItem(key), removeItem: (key) => storage.removeItem(key), key: (at) => storage.key(at), get length() { return storage.length; },
    setItem: (key, value) => { if (state.full) throw new Error("QuotaExceededError"); storage.setItem(key, value); },
  }), 5);
  return { storage, state, drafts };
};

test("with no room left the newest changes are still read back, and are kept once there is room", () => {
  const { storage, state, drafts } = crowded();
  drafts.write("device", "dish", "first");
  drafts.flush();
  state.full = true;
  drafts.write("device", "dish", "second");
  drafts.flush();
  assert.equal(drafts.read("device", "dish"), "second");
  assert.match(storage.getItem(storage.key(0)), /first/);
  assert.equal(drafts.atRisk(), true);
  state.full = false;
  assert.equal(drafts.atRisk(), false);
  assert.match(storage.getItem(storage.key(0)), /second/);
});

test("a save under another name loses nothing when there is no room left", () => {
  const { state, drafts } = crowded();
  drafts.write("device", "break-even:summer", { price: 14 }, undefined, "summer");
  drafts.flush();
  state.full = true;
  let told = "";
  drafts.follow("device", "break-even:summer", "break-even:winter", "winter", (message) => { told = message; });
  assert.deepEqual(drafts.read("device", "break-even:winter"), { price: 14 });
  assert.equal(drafts.base("device", "break-even:winter"), "winter");
  assert.deepEqual(drafts.unsaved("device"), ["break-even:winter"]);
  assert.equal(told, DRAFT_FAILED);
});

test("a save drops what was sent, and nothing that was typed since", () => {
  const storage = memoryStorage();
  const drafts = createDrafts(() => storage, 5);
  const kept = () => [drafts.read("device", "dish"), drafts.base("device", "dish")];
  const start = (value) => drafts.write("device", "dish", value, undefined, "v1");

  start("a");
  assert.equal(drafts.settle("device", "dish", "a", "v2", "a"), undefined); // nothing typed since
  assert.deepEqual(kept(), [undefined, undefined]);

  start("ab"); // the screen that sent "a" shows "ab" by now
  assert.equal(drafts.settle("device", "dish", "a", "v2", "ab"), "ab");
  assert.deepEqual(kept(), ["ab", "v2"]);

  drafts.remove("device", "dish"); // typed back to what it was before, so nothing was kept
  assert.equal(drafts.settle("device", "dish", "a", "v2", ""), "");
  assert.deepEqual(kept(), ["", "v2"]);

  start("abc"); // the screen was left and opened again, and typing went on there
  assert.equal(drafts.settle("device", "dish", "a", "v2"), "abc");
  assert.deepEqual(kept(), ["abc", "v2"]);

  start("other tab"); // this screen still shows what it sent
  assert.equal(drafts.settle("device", "dish", "a", "v2", "a"), undefined);
  assert.deepEqual(kept(), ["other tab", "v1"]);

  drafts.clear("device"); // signed out meanwhile
  assert.equal(drafts.settle("device", "dish", "a", "v2"), undefined);
  assert.deepEqual(kept(), [undefined, undefined]);
});

test("following to the same place keeps what is there", () => {
  const storage = memoryStorage();
  const drafts = createDrafts(() => storage, 5);
  drafts.write("device", "payroll:new", "typed", undefined, "v1");
  drafts.follow("device", "payroll:new", "payroll:new", "v2");
  assert.equal(drafts.read("device", "payroll:new"), "typed");
  assert.equal(drafts.base("device", "payroll:new"), "v2");
});

test("same compares saved data, not key order", () => {
  assert.equal(same({ a: 1, b: [1, { c: 2, d: 3 }] }, { b: [1, { d: 3, c: 2 }], a: 1, e: undefined }), true);
  assert.equal(same([1, 2], [2, 1]), false);
  assert.equal(same("", null), false);
});

test("what was typed during a save under another name goes along with it", () => {
  const { drafts } = make();
  drafts.write("device", "break-even:summer", { price: 14 }, undefined, "version of summer");
  drafts.write("device", "break-even:winter", { price: 99 }, undefined, "older winter");
  drafts.follow("device", "break-even:summer", "break-even:winter", "newest winter");
  assert.equal(drafts.read("device", "break-even:summer"), undefined);
  assert.deepEqual(drafts.read("device", "break-even:winter"), { price: 14 });
  assert.equal(drafts.base("device", "break-even:winter"), "newest winter");
});

test("saving over another one leaves nothing unsaved there", () => {
  const { drafts } = make();
  drafts.write("device", "payroll:north", { rate: 29 });
  drafts.follow("device", "payroll:new", "payroll:north", "newest north");
  assert.deepEqual(drafts.unsaved("device"), []);
});

test("unsaved changes name the tools they are in, each once", () => {
  assert.deepEqual(draftPaths(["break-even:summer", "break-even:winter", "permit:new", "kitchen:first", "unknown"]), ["/break-even", "/paper-trail", "/kitchen-builder"]);
});
