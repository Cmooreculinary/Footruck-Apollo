import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("sign-in says the password rule, what a lost code means, and when accounts are closed", () => {
  const login = source("pages/LoginPage.jsx");
  assert.match(login, /At least 8 characters\./);
  assert.match(login, /nobody can open the account/);
  assert.match(login, /SupportLink/);
  assert.match(login, /Accounts are not open yet/);
  assert.match(login, /safeNext\(params\.get\("next"\)\)/);
});

test("Account can copy, restore and erase what is on the device, and reports a server it cannot reach", () => {
  const account = source("pages/AccountPage.jsx");
  for (const words of ["Download a copy", "Restore from a copy", "Erase my work from this device", "We could not reach the server", "not for reading"]) {
    assert.ok(account.includes(words), words);
  }
});

test("signing in says so when unsaved work stays on the device, and Account explains why", () => {
  const auth = source("contexts/AuthContext.jsx");
  // What move() hands back is what stayed. Dropping it would bring back a silent loss.
  assert.match(auth, /const stayed = takeDrafts \? drafts\.move\('device', authenticatedUser\.user_id\) : \[\];/);
  assert.match(auth, /if \(stayed\.length\) \{\s*const notice = stayedNotice\(toolNames\(stayed\)\);\s*toast\.warning\(notice\.title, \{ description: notice\.text/);
  const account = source("pages/AccountPage.jsx");
  assert.match(account, /drafts\.clashes\("device", user\.user_id\)/);
  assert.match(account, /\{clashNames\.length > 0 && <p[^>]*>Your account already has unsaved changes in \{clashNames\.join\(", "\)\}\. Save those first\. Until then, these stay on this device\.<\/p>\}/);
});
