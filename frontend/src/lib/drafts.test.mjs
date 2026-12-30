import test from "node:test";
import assert from "node:assert/strict";
import { createDrafts, DRAFT_FAILED, draftPaths, same, stayedNotice } from "./drafts.mjs";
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

// The account has one draft and the device a different one, written in the order given.
const clash = async (first, second) => {
  const { drafts } = make();
  drafts.write(first, "dish", `typed as ${first}`, undefined, "v1");
  drafts.flush();
  await wait(5);
  drafts.write(second, "dish", `typed as ${second}`, undefined, "v1");
  drafts.write("device", "payroll:t2", "moved");
  return drafts;
};
const nothingReplaced = (drafts) => {
  assert.deepEqual(drafts.move("device", "user_a"), ["dish"]);
  assert.equal(drafts.read("user_a", "dish"), "typed as user_a");
  assert.equal(drafts.base("user_a", "dish"), "v1");
  assert.equal(drafts.read("device", "dish"), "typed as device");
  assert.equal(drafts.read("user_a", "payroll:t2"), "moved");
  assert.deepEqual(drafts.unsaved("device"), ["dish"]);
};

test("signing in does not replace the account's older unsaved work with newer signed-out work", async () => {
  nothingReplaced(await clash("user_a", "device"));
});

test("signing in does not drop older signed-out work when the account's is newer", async () => {
  nothingReplaced(await clash("device", "user_a"));
});

test("the same unsaved work on both sides is kept once, as the account had it", async () => {
  const { drafts } = make();
  drafts.write("user_a", "dish", { name: "Taco", price: 4 }, undefined, "v1");
  drafts.flush();
  await wait(5);
  drafts.write("device", "dish", { price: 4, name: "Taco" });
  assert.deepEqual(drafts.move("device", "user_a"), []);
  assert.deepEqual(drafts.unsaved("device"), []);
  assert.deepEqual(drafts.read("user_a", "dish"), { name: "Taco", price: 4 });
  assert.equal(drafts.base("user_a", "dish"), "v1");
});

test("work only the signed-out person has moves to the account, without its base", () => {
  const { drafts } = make();
  drafts.write("device", "dish", "typed", undefined, "v1");
  assert.deepEqual(drafts.move("device", "user_a"), []);
  assert.equal(drafts.read("user_a", "dish"), "typed");
  assert.equal(drafts.base("user_a", "dish"), undefined);
  assert.deepEqual(drafts.unsaved("device"), []);
});

test("of two remembered choices the newer stays, and neither counts as a clash", async () => {
  const { drafts, storage } = make();
  drafts.write("user_a", "recipe-open", "older");
  drafts.write("device", "scaling", "older");
  drafts.flush();
  await wait(5);
  drafts.write("device", "recipe-open", "newer");
  drafts.write("user_a", "scaling", "newer");
  assert.deepEqual(drafts.clashes("device", "user_a"), []);
  assert.deepEqual(drafts.move("device", "user_a"), []);
  assert.equal(drafts.read("user_a", "recipe-open"), "newer");
  assert.equal(drafts.read("user_a", "scaling"), "newer");
  assert.equal(drafts.read("device", "recipe-open"), undefined);
  assert.equal(storage.length, 2);
});

test("clashes are listed until the account's changes are gone, then the rest moves", () => {
  const { drafts } = make();
  drafts.write("user_a", "dish", "account");
  drafts.write("user_a", "recipe", "same");
  drafts.write("device", "dish", "device");
  drafts.write("device", "recipe", "same");
  drafts.write("device", "payroll:t2", "only here");
  assert.deepEqual(drafts.clashes("device", "user_a"), ["dish"]);
  assert.deepEqual(drafts.move("device", "user_a"), ["dish"]);
  drafts.remove("user_a", "dish"); // saved, or thrown away
  assert.deepEqual(drafts.clashes("device", "user_a"), []);
  assert.deepEqual(drafts.move("device", "user_a"), []);
  assert.equal(drafts.read("user_a", "dish"), "device");
  assert.deepEqual(drafts.unsaved("device"), []);
});

test("the notice says which tools, and that nothing is gone", () => {
  const named = stayedNotice(["Signature Dish"]);
  assert.match(named.text, /unsaved changes in Signature Dish\./);
  assert.match(named.text, /still on this device/);
  const unnamed = stayedNotice([]);
  assert.match(unnamed.text, /^Your account already has unsaved changes\. /);
  assert.match(unnamed.text, /still on this device/);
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

test("signing in with no room left keeps the stored copy, however often the move is tried", () => {
  const { storage, state, drafts } = crowded();
  drafts.write("device", "dish", "typed signed out");
  drafts.flush();
  state.full = true;
  assert.deepEqual(drafts.move("device", "user_a"), []); // at sign-in
  assert.deepEqual(drafts.move("device", "user_a"), []); // again, from the Account page
  assert.equal(drafts.read("user_a", "dish"), "typed signed out");
  assert.equal(storage.length, 1, "The copy the browser could keep is still there if the tab is closed now.");
  assert.match(storage.getItem(storage.key(0)), /typed signed out/);
  state.full = false;
  assert.deepEqual(drafts.move("device", "user_a"), []);
  assert.equal(drafts.read("user_a", "dish"), "typed signed out");
  assert.deepEqual(drafts.unsaved("device"), []);
  assert.equal(drafts.atRisk(), false);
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
