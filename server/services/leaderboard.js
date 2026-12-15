// ============================================================
// services/leaderboard.js — the public leaderboard projection.
// Only display name, level and score leave the server: never the
// email, role or world state of other players.
// ============================================================

const LEADERBOARD_SIZE = 20;

/**
 * @param {{ id: string, data: object }[]} docs users, highest score first
 * @param {string} myUid the caller, marked with `me`
 */
const toLeaderboard = (docs, myUid) =>
  docs.slice(0, LEADERBOARD_SIZE).map(({ id, data }, i) => ({
    rank: i + 1,
    uid: id,
    me: id === myUid,
    displayName: (data.displayName || "Player").slice(0, 40),
    level: data.level || 1,
    totalScore: data.totalScore || 0,
    // CyberCity scenarios blocked, plus any old missions completed.
    cleared: (data.worldState?.completed?.length || 0) + (data.missionsCompleted || 0),
  }));

module.exports = { LEADERBOARD_SIZE, toLeaderboard };
