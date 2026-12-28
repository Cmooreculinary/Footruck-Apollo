import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MAX_UPLOAD_BYTES, fileProblem, keepExtension } from "./files.mjs";

const page = (name) => readFileSync(new URL(`../pages/${name}.jsx`, import.meta.url), "utf8");

test("only real documents and photos within the size limit can be added", () => {
  assert.equal(fileProblem({ name: "Plan.PDF", size: 10 }), "");
  assert.equal(fileProblem({ name: "photo.heic", size: MAX_UPLOAD_BYTES }), "");
  assert.match(fileProblem({ name: "tool.exe", size: 10 }), /kind of file/);
  assert.match(fileProblem({ name: "page.html", size: 10 }), /kind of file/);
  assert.match(fileProblem({ name: "empty.txt", size: 0 }), /empty/);
  assert.match(fileProblem({ name: "big.pdf", size: MAX_UPLOAD_BYTES + 1 }), /2 MB/);
});

test("a renamed file keeps its ending", () => {
  assert.equal(keepExtension("Fire plan", "scan.pdf"), "Fire plan.pdf");
  assert.equal(keepExtension("Fire plan.PDF", "scan.pdf"), "Fire plan.PDF");
  assert.equal(keepExtension("  ", "scan.pdf"), "");
});

test("the launch screens work without an account and never use the browser's confirm box", () => {
  for (const name of ["LaunchChecklist", "PaperTrailPermits", "DayOneSimulator"]) {
    assert.doesNotMatch(page(name), /Sign in/, name);
  }
  for (const name of ["LaunchChecklist", "PaperTrailPermits", "DayOneSimulator", "CrewQuartersTraining"]) {
    assert.doesNotMatch(page(name), /window\.confirm|\bPhase \d|Bible|text-\[1[01]px\]/, name);
  }
});

test("starting practice over clears what was saved", () => {
  assert.match(page("DayOneSimulator"), /clearSimulationProgress\(\)/);
});
