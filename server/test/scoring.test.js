const test = require("node:test");
const assert = require("node:assert/strict");

const {
  calculateLevel,
  isPassed,
  isUnlocked,
  pointsForAttempt,
  scoreResponses,
  speedBonus,
} = require("../services/scoring");
const {
  MISSION_LIST,
  getMission,
  getMissionSummary,
  getPlayableMission,
} = require("../content/missions");

test("calculateLevel follows the score thresholds", () => {
  assert.equal(calculateLevel(0), 1);
  assert.equal(calculateLevel(399), 1);
  assert.equal(calculateLevel(400), 2);
  assert.equal(calculateLevel(999), 3);
  assert.equal(calculateLevel(5000), 10);
  assert.equal(calculateLevel(999999), 10);
});

test("speedBonus is full when fast, zero when slow, linear between", () => {
  assert.equal(speedBonus(1000, 25), 25);
  assert.equal(speedBonus(8000, 25), 25);
  assert.equal(speedBonus(19000, 25), 13);
  assert.equal(speedBonus(30000, 25), 0);
  assert.equal(speedBonus(999999, 25), 0);
  assert.equal(speedBonus(1000, 0), 0);
  assert.equal(speedBonus(-5, 25), 0);
  assert.equal(speedBonus("abc", 25), 0);
});

test("scoreResponses sums base points and bonuses for correct answers only", () => {
  const mission = getMission("phishing");
  const result = scoreResponses(mission, {
    i_1: { correct: true, bonus: 25 },
    i_2: { correct: false, bonus: 25 },
    i_3: { correct: true, bonus: 10 },
  });

  assert.equal(result.score, 100 + 25 + 100 + 10);
  assert.equal(result.bonusPoints, 35);
  assert.equal(result.correctCount, 2);
  assert.equal(result.answeredCount, 3);
  assert.equal(result.totalItems, 4);
  assert.equal(result.percentage, 50);
  assert.equal(result.maxScore, 4 * 125);
});

test("scoreResponses ignores unknown and missing responses", () => {
  const mission = getMission("banking");
  const result = scoreResponses(mission, { nope: { correct: true } });

  assert.equal(result.score, 0);
  assert.equal(result.answeredCount, 0);
  assert.equal(result.maxScore, 5 * 125);
});

test("pass mark uses accuracy, not points", () => {
  const mission = getMission("phishing"); // passPercent 70
  assert.equal(isPassed(mission, 75), true);
  assert.equal(isPassed(mission, 50), false);
});

test("missions unlock in order and stay unlocked once passed", () => {
  const tutorial = getMission("tutorial");
  const phishing = getMission("phishing");
  const banking = getMission("banking");

  assert.equal(isUnlocked(tutorial, {}), true);
  assert.equal(isUnlocked(phishing, {}), false);
  assert.equal(isUnlocked(phishing, { completedMissionIds: ["tutorial"] }), true);
  assert.equal(isUnlocked(banking, { completedMissionIds: ["tutorial"] }), false);
  // A legacy player who passed phishing without the tutorial keeps access.
  assert.equal(isUnlocked(phishing, { completedMissionIds: ["phishing"] }), true);
  assert.equal(isUnlocked(banking, { completedMissionIds: ["phishing"] }), true);
});

test("only improvement over the best score earns points", () => {
  assert.equal(pointsForAttempt({}, "phishing", 300), 300);
  assert.equal(pointsForAttempt({ missionBest: { phishing: 300 } }, "phishing", 250), 0);
  assert.equal(pointsForAttempt({ missionBest: { phishing: 300 } }, "phishing", 350), 50);
  // Legacy completion with no recorded best earns nothing more.
  assert.equal(pointsForAttempt({ completedMissionIds: ["phishing"] }, "phishing", 400), 0);
});

test("every mission is well-formed", () => {
  const ids = new Set(MISSION_LIST.map((mission) => mission.id));
  for (const mission of MISSION_LIST) {
    const optionIds = mission.options.map((option) => option.id);
    for (const dep of mission.unlockAfter) assert.ok(ids.has(dep), `${mission.id} depends on unknown ${dep}`);
    const itemIds = mission.items.map((item) => item.id);
    assert.equal(new Set(itemIds).size, itemIds.length, `${mission.id} has duplicate item ids`);
    for (const item of mission.items) {
      assert.ok(optionIds.includes(item.correctOptionId), `${mission.id}#${item.id} has an invalid answer`);
      assert.ok(item.explanation, `${mission.id}#${item.id} needs an explanation`);
      assert.ok(item.view && typeof item.view === "object", `${mission.id}#${item.id} needs a view`);
    }
  }
});

test("mission unlock chain has no cycles", () => {
  const byId = Object.fromEntries(MISSION_LIST.map((mission) => [mission.id, mission]));
  const visit = (id, seen = new Set()) => {
    assert.equal(seen.has(id), false, `cycle at ${id}`);
    seen.add(id);
    byId[id].unlockAfter.forEach((dep) => visit(dep, new Set(seen)));
  };
  MISSION_LIST.forEach((mission) => visit(mission.id));
});

test("player-facing mission payloads never expose answer keys", () => {
  for (const mission of MISSION_LIST) {
    for (const payload of [getMissionSummary(mission), getPlayableMission(mission)]) {
      const json = JSON.stringify(payload);
      assert.equal(json.includes("correctOptionId"), false, mission.id);
      assert.equal(json.includes("clues"), false, mission.id);
      assert.equal(json.includes("explanation"), false, mission.id);
    }
    assert.equal("items" in getMissionSummary(mission), false);
  }
});

test("unknown missions return null", () => {
  assert.equal(getMission("does-not-exist"), null);
});
