const test = require("node:test");
const assert = require("node:assert/strict");

const { calculateLevel, scoreResponses } = require("../services/scoring");
const { getMission, getMissionSummary } = require("../content/missions");

test("calculateLevel follows the score thresholds", () => {
  assert.equal(calculateLevel(0), 1);
  assert.equal(calculateLevel(399), 1);
  assert.equal(calculateLevel(400), 2);
  assert.equal(calculateLevel(999), 3);
  assert.equal(calculateLevel(5000), 10);
  assert.equal(calculateLevel(999999), 10);
});

test("scoreResponses counts only correct answers", () => {
  const mission = getMission("phishing");
  const result = scoreResponses(mission, {
    i_1: { correct: true },
    i_2: { correct: false },
    i_3: { correct: true },
  });

  assert.equal(result.score, 200);
  assert.equal(result.maxScore, 400);
  assert.equal(result.answeredCount, 3);
  assert.equal(result.totalItems, 4);
  assert.equal(result.percentage, 50);
});

test("scoreResponses ignores unknown and missing responses", () => {
  const mission = getMission("banking");
  const result = scoreResponses(mission, { nope: { correct: true } });

  assert.equal(result.score, 0);
  assert.equal(result.answeredCount, 0);
  assert.equal(result.maxScore, 500);
});

test("mission summaries never expose answer keys", () => {
  const summary = getMissionSummary(getMission("phishing"));
  assert.equal(summary.totalItems, 4);
  assert.equal(summary.pointsPerItem, 100);
  assert.equal("items" in summary, false);
  assert.equal(JSON.stringify(summary).includes("correctOptionId"), false);
});

test("unknown missions return null", () => {
  assert.equal(getMission("does-not-exist"), null);
});
