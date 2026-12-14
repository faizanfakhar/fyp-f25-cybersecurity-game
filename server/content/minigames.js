// ============================================================
// content/minigames.js — plausibility limits for mini-game result
// summaries (GAME_PLAN §8). The server rejects results outside
// these: a score above max, a game shorter than any human could
// finish it, more events than the game can produce. Each game's
// phase tunes its own numbers.
// ============================================================

const DEFAULT_LIMITS = { maxScore: 1000, minDurationMs: 10000, maxDurationMs: 5 * 60 * 1000, maxEvents: 500 };

const MINIGAMES = Object.freeze({
  "router-setup": { ...DEFAULT_LIMITS },
  "password-forge": { ...DEFAULT_LIMITS },
  "red-flag-hunt": { ...DEFAULT_LIMITS },
  "ransomware-recovery": { ...DEFAULT_LIMITS },
  "log-detective": { ...DEFAULT_LIMITS },
  "packet-firewall": { ...DEFAULT_LIMITS },
  "network-isolator": { ...DEFAULT_LIMITS },
  "patch-rush": { ...DEFAULT_LIMITS },
  "segment-the-plant": { ...DEFAULT_LIMITS },
});

module.exports = { MINIGAMES, DEFAULT_LIMITS };
