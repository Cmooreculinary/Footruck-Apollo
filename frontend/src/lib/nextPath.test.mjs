import test from "node:test";
import assert from "node:assert/strict";
import { safeNext, signInPath } from "./nextPath.mjs";

test("signing in returns to a page of this site", () => {
  assert.equal(safeNext("/break-even"), "/break-even");
  assert.equal(safeNext("/pricing?purchase=cs_1#top"), "/pricing?purchase=cs_1#top");
  assert.equal(signInPath("/payroll?x=1", true), "/login?next=%2Fpayroll%3Fx%3D1&new=1");
  assert.equal(signInPath("/payroll"), "/login?next=%2Fpayroll");
});

test("an address that would leave the site, or loop, goes to the dashboard", () => {
  for (const bad of [
    null, undefined, "", "break-even", "https://evil.example", "//evil.example", "/\\evil.example", "/\t/evil.example",
    "/\n/evil.example", "javascript:alert(1)", "/..//evil.example", "/.//evil.example", "/login", "/login?next=/a", "/login/",
  ]) assert.equal(safeNext(bad), "/dashboard", JSON.stringify(bad));
});
