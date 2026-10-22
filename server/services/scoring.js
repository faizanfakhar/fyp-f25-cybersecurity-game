// ============================================================
// services/scoring.js — Pure scoring and level rules
// Kept free of Firebase imports so it can be unit tested.
// ============================================================

const LEVEL_THRESHOLDS = [0, 400, 700, 1000, 1500, 2000, 2500, 3000, 4000, 5000];

const calculateLevel = (totalScore) => {
  const score = Number(totalScore) || 0;
  let level = 1;
  for (let i = 1; i < LEVEL_THRESHOLDS.length; i += 1) {
    if (score >= LEVEL_THRESHOLDS[i]) level = i + 1;
  }
  return level;
};

const responseKey = (itemId) => `i_${itemId}`;

const scoreResponses = (mission, responses = {}) => {
  let score = 0;
  let answeredCount = 0;

  for (const item of mission.items) {
    const response = responses[responseKey(item.id)];
    if (!response) continue;
    answeredCount += 1;
    if (response.correct === true) score += mission.pointsPerItem;
  }

  const maxScore = mission.items.length * mission.pointsPerItem;
  return {
    score,
    maxScore,
    answeredCount,
    totalItems: mission.items.length,
    percentage: maxScore > 0 ? Math.round((score / maxScore) * 100) : 0,
  };
};

module.exports = {
  LEVEL_THRESHOLDS,
  calculateLevel,
  responseKey,
  scoreResponses,
};
