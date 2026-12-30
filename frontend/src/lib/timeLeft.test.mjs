import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { TOOLS } from "../config/tools.js";
import { canBuyYear, timeNotice } from "./timeLeft.mjs";

const now = new Date(2027, 0, 10, 15, 0).getTime();
const inHours = (hours) => new Date(now + hours * 3600 * 1000).toISOString();
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("nobody sees a clock while nothing is on sale", () => {
  assert.equal(timeNotice(null, now), null);
  assert.equal(timeNotice({ plan: "free", until: null }, now), null);
  assert.equal(timeNotice({ balance: 10_000 }, now), null, "work kept on the device has no clock");
});

test("the free day says when it ends", () => {
  assert.match(timeNotice({ plan: "trial", until: inHours(24) }, now).text, /tomorrow at 3:00\sPM/);
  assert.match(timeNotice({ plan: "trial", until: inHours(2) }, now).text, /today at 5:00\sPM/);
});

test("when time runs out, it says the work can still be seen", () => {
  for (const wallet of [{ plan: "ended", until: inHours(-5) }, { plan: "trial", until: inHours(-1) }]) {
    const notice = timeNotice(wallet, now);
    assert.equal(notice.ended, true);
    assert.match(notice.text, /still see and download/);
  }
});

test("a paid year is quiet until its last 30 days", () => {
  const far = { plan: "year", until: inHours(24 * 31) };
  const near = { plan: "year", until: inHours(24 * 20) };
  assert.equal(timeNotice(far, now), null);
  assert.equal(canBuyYear(far, now), false);
  assert.match(timeNotice(near, now).text, /January 30, 2027/);
  assert.equal(canBuyYear(near, now), true);
});

test("an account is asked for only once selling is on, and only on the tools", () => {
  const app = read("App.jsx");
  assert.match(app, /!loading && service\.shop && !user && !authError/);
  const [, tools] = app.match(/<Route element=\{<NeedsAccount \/>\}>([\s\S]*?)\n {8}<\/Route>/);
  for (const path of ["/", "/pricing", "/login", "/account", "/privacy", "/terms", "/truck-showroom"]) assert.ok(!tools.includes(`path="${path}"`), path);
  for (const { path } of TOOLS) assert.ok(path === "/truck-showroom" || tools.includes(`path="${path}"`), path);
  assert.ok(tools.includes('path="/dashboard"'));
});
