const test = require("node:test");
const assert = require("node:assert/strict");
const { BADGES, evaluateBadges } = require("../content/badges");
const { MISSION_LIST, getMission } = require("../content/missions");

test("badge ids are unique and fully described", () => {
  const ids = BADGES.map((b) => b.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const b of BADGES) assert.ok(b.title && b.description && b.icon, b.id);
});

test("mission-set badges follow the passed missions", () => {
  const at = (completedMissionIds, totalScore = 0) => evaluateBadges({ user: { completedMissionIds, totalScore } });
  assert.deepEqual(at([]), []);
  assert.ok(at(["tutorial"]).includes("fresh_recruit")); // legacy passes still count
  assert.ok(at(["phishing"]).includes("fresh_recruit"));
  assert.equal(at(["phishing"]).includes("bank_guardian"), false);
  assert.ok(at(["phishing", "banking"]).includes("bank_guardian"));
  assert.ok(at(["corporate"]).includes("network_defender"));
  assert.ok(at(["healthcare"]).includes("patient_protector"));
  assert.ok(at([], 1000).includes("cyber_defender"));
  assert.equal(at([], 999).includes("cyber_defender"), false);
  // Every mission is retired, so nobody earns Full Clearance just by having
  // passed "all" of an empty catalogue.
  assert.equal(MISSION_LIST.length, 0);
  assert.equal(at([]).includes("full_clearance"), false);
  assert.equal(at(["phishing", "banking", "corporate", "healthcare"]).includes("full_clearance"), false);
});

test("perfect_run ignores the tutorial; speed_demon needs 75% of the bonus", () => {
  const perfect = { percentage: 100, bonusPoints: 0, passed: true };
  assert.equal(evaluateBadges({ mission: getMission("tutorial"), result: perfect }).includes("perfect_run"), false);
  assert.ok(evaluateBadges({ mission: getMission("phishing"), result: perfect }).includes("perfect_run"));

  const mission = getMission("phishing"); // 4 items x 25 = 100 max bonus
  const speed = (bonusPoints) => evaluateBadges({ mission, result: { percentage: 100, bonusPoints, passed: true } });
  assert.ok(speed(75).includes("speed_demon"));
  assert.equal(speed(74).includes("speed_demon"), false);
});
