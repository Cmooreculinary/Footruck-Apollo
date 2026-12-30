import assert from "node:assert/strict";
import test from "node:test";
import { DAY_ORDER, DAY_SCENARIOS, DAY_STAGES, RESULTS, savedAnswers, tally } from "./dayOne.mjs";

test("every question belongs to one part of the day and has exactly one best move", () => {
  assert.equal(new Set(DAY_ORDER).size, DAY_ORDER.length);
  assert.deepEqual([...DAY_ORDER].sort((a, b) => a - b), Object.keys(DAY_SCENARIOS).map(Number));
  assert.equal(DAY_STAGES.length, 3);
  for (const scenario of Object.values(DAY_SCENARIOS)) {
    assert.equal(scenario.choices.filter((choice) => choice.result === "best").length, 1, scenario.title);
    assert.ok(scenario.lesson);
    for (const choice of scenario.choices) assert.ok(RESULTS[choice.result] && choice.outcome, scenario.title);
  }
});

test("the score counts best moves on the first answer and lists the rest to practice", () => {
  const answers = savedAnswers([
    { scenario_id: 3, selected_answer: "C", is_correct: true },
    { scenario_id: 4, selected_answer: "A", is_correct: false },
    { scenario_id: 99, selected_answer: "A", is_correct: true },
  ]);
  const score = tally(answers);
  assert.equal(score.answered, 2);
  assert.equal(score.best, 1);
  assert.deepEqual(score.again, [4]);
  assert.equal(score.left.length, DAY_ORDER.length - 2);
});

test("an answer marked under the old wording of a question is asked again", () => {
  // The cold-food question used to have "remake" as B. B is now "money back".
  assert.deepEqual(savedAnswers([{ scenario_id: 2, selected_answer: "B", is_correct: true }]), {});
});

test("the refuelling rule is taught in the lesson, after a short answer", () => {
  const best = DAY_SCENARIOS[9].choices.find((choice) => choice.result === "best");
  assert.equal(best.outcome, "Off and cool first, then fuel. Ten slow minutes beat a fire.");
  assert.equal(DAY_SCENARIOS[9].lesson, "Fill the generator before you open, and know how many hours a full tank lasts. Many fire rules allow refueling only while you are closed. Keep spare gas in a proper can, outside the kitchen and away from flames.");
  assert.deepEqual(Object.keys(DAY_SCENARIOS).map(Number), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
});
