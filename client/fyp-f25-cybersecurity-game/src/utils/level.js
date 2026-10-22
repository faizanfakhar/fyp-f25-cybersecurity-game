// Keep in sync with server/services/scoring.js
export const LEVEL_THRESHOLDS = [0, 400, 700, 1000, 1500, 2000, 2500, 3000, 4000, 5000];

export const levelProgress = (totalScore, level) => {
  const score = Number(totalScore) || 0;
  const safeLevel = Math.min(Math.max(Number(level) || 1, 1), LEVEL_THRESHOLDS.length);

  if (safeLevel >= LEVEL_THRESHOLDS.length) {
    return { current: 1, needed: 1, percent: 100 };
  }

  const currentThreshold = LEVEL_THRESHOLDS[safeLevel - 1];
  const nextThreshold = LEVEL_THRESHOLDS[safeLevel];
  const current = Math.max(0, score - currentThreshold);
  const needed = Math.max(1, nextThreshold - currentThreshold);

  return {
    current,
    needed,
    percent: Math.min(100, Math.round((current / needed) * 100)),
  };
};
