// ============================================================
// services/scoring.js — Pure scoring, level and unlock rules
// Kept free of Firebase imports so it can be unit tested.
// ============================================================

const LEVEL_THRESHOLDS = [0, 400, 700, 1000, 1500, 2000, 2500, 3000, 4000, 5000];

// Speed bonus window: full bonus if answered within FAST_MS, none after SLOW_MS.
const FAST_MS = 8000;
const SLOW_MS = 30000;

const calculateLevel = (totalScore) => {
  const score = Number(totalScore) || 0;
  let level = 1;
  for (let i = 1; i < LEVEL_THRESHOLDS.length; i += 1) {
    if (score >= LEVEL_THRESHOLDS[i]) level = i + 1;
  }
  return level;
};

const responseKey = (itemId) => `i_${itemId}`;

// Bonus points for a correct answer, scaled linearly by how quickly it was given.
// `elapsedMs` must be measured by the server, never trusted from the client.
const speedBonus = (elapsedMs, maxBonus) => {
  if (!maxBonus || maxBonus <= 0) return 0;
  const elapsed = Number(elapsedMs);
  if (!Number.isFinite(elapsed) || elapsed < 0) return 0;
  if (elapsed <= FAST_MS) return maxBonus;
  if (elapsed >= SLOW_MS) return 0;
  const remaining = (SLOW_MS - elapsed) / (SLOW_MS - FAST_MS);
  return Math.round(maxBonus * remaining);
};

// Summarise an attempt. `score` includes speed bonuses; `percentage` is
// accuracy only (correct / total), which is what the pass mark uses.
const scoreResponses = (mission, responses = {}) => {
  let score = 0;
  let bonusPoints = 0;
  let correctCount = 0;
  let answeredCount = 0;

  for (const item of mission.items) {
    const response = responses[responseKey(item.id)];
    if (!response) continue;
    answeredCount += 1;
    if (response.correct === true) {
      correctCount += 1;
      score += mission.pointsPerItem;
      const bonus = Number(response.bonus) || 0;
      score += bonus;
      bonusPoints += bonus;
    }
  }

  const totalItems = mission.items.length;
  const maxScore = totalItems * (mission.pointsPerItem + (mission.speedBonusMax || 0));
  return {
    score,
    bonusPoints,
    maxScore,
    correctCount,
    answeredCount,
    totalItems,
    percentage: totalItems > 0 ? Math.round((correctCount / totalItems) * 100) : 0,
  };
};

const isPassed = (mission, percentage) => percentage >= mission.passPercent;

// Missions the player has passed. `completedMissionIds` is the legacy name
// and now means "passed".
const passedSet = (user = {}) =>
  new Set(Array.isArray(user.completedMissionIds) ? user.completedMissionIds : []);

const isUnlocked = (mission, user = {}) => {
  const passed = passedSet(user);
  if (passed.has(mission.id)) return true;
  return (mission.unlockAfter || []).every((id) => passed.has(id));
};

// Points awarded for an attempt: only the improvement over the best earlier
// score counts, so replays cannot be farmed. Players who finished a mission
// under the old rules have no recorded best, so they earn nothing more.
const pointsForAttempt = (user = {}, missionId, score) => {
  const best = user.missionBest?.[missionId];
  if (typeof best === "number") return Math.max(0, score - best);
  return passedSet(user).has(missionId) ? 0 : score;
};

module.exports = {
  FAST_MS,
  LEVEL_THRESHOLDS,
  SLOW_MS,
  calculateLevel,
  isPassed,
  isUnlocked,
  passedSet,
  pointsForAttempt,
  responseKey,
  scoreResponses,
  speedBonus,
};
