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

test("emergency advice prioritizes evacuation and limits extinguisher use", () => {
  const best = id => DAY_SCENARIOS[id].choices.find(choice => choice.result === "best");
  assert.match(best(4).text, /away.*911/);
  assert.match(best(7).outcome, /trained.*clear exit.*Class K/);
  assert.equal(DAY_SCENARIOS[7].choices.find(choice => choice.id === "D").result, "risky");
  assert.match(best(10).outcome, /6 hours total/);
});
