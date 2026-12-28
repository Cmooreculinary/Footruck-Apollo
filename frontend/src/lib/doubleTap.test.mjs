import test from "node:test";
import assert from "node:assert/strict";
import { guardDoubleTaps } from "./doubleTap.js";

const page = { on: {}, addEventListener(kind, handler) { this.on[kind] = handler; } };
guardDoubleTaps(page);
const button = (dataset = {}) => { const self = { dataset, closest: () => self }; return self; };
const plain = { closest: () => null };
let clock = 0;
/** Taps at x, y after `wait` milliseconds. Says whether the tap got through. */
const tap = (target, wait, { x = 100, y = 100, detail = 1 } = {}) => {
  clock += wait;
  let stopped = 0;
  const stop = () => { stopped += 1; };
  page.on.click({ target, detail, clientX: x, clientY: y, timeStamp: clock, preventDefault: stop, stopPropagation: stop });
  return stopped === 0;
};

test("a double tap does not press what slid under the finger", () => {
  const [first, next] = [button(), button()];
  assert.equal(tap(first, 1000), true);
  assert.equal(tap(next, 120), false);
  assert.equal(tap(next, 200), false); // still the same flurry, counted from the first tap
  assert.equal(tap(next, 400), true);
});

test("the same button may be tapped quickly, unless it turns into its opposite", () => {
  const plus = button();
  assert.deepEqual([tap(plus, 1000), tap(plus, 90), tap(plus, 90)], [true, true, true]);
  const toggle = button({ steady: "" });
  assert.deepEqual([tap(toggle, 1000), tap(toggle, 90), tap(toggle, 400)], [true, false, true]);
});

test("taps somewhere else, after scrolling, on plain page or from the keyboard always count", () => {
  assert.deepEqual([tap(button(), 1000), tap(button(), 100, { y: 160 })], [true, true]);
  assert.equal(tap(button(), 1000), true);
  page.on.touchmove();
  assert.equal(tap(button(), 100), true);
  assert.deepEqual([tap(plain, 1000), tap(button(), 100)], [true, true]);
  assert.deepEqual([tap(button(), 1000), tap(button(), 100, { detail: 0 })], [true, true]);
});
