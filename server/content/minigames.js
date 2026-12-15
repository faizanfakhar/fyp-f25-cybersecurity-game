// ============================================================
// content/minigames.js — plausibility limits for mini-game result
// summaries (GAME_PLAN §8). The server rejects results outside
// these: a score above max, a game shorter than any human could
// finish it, more events than the game can produce. Each game's
// phase tunes its own numbers.
// ============================================================

const DEFAULT_LIMITS = { maxScore: 1000, minDurationMs: 10000, maxDurationMs: 5 * 60 * 1000, maxEvents: 500 };

const MINIGAMES = Object.freeze({
  // Phase 4 games: 60–120 s rounds; a perfect run still takes several seconds.
  "router-setup": { maxScore: 1000, minDurationMs: 6000, maxDurationMs: 150000, maxEvents: 300 },
  "password-forge": { maxScore: 1000, minDurationMs: 6000, maxDurationMs: 150000, maxEvents: 300 },
  // Phase 5: Red-Flag Hunt is scored here from the marked segments
  // (the client's score is ignored); recovery is a 3-step timed run.
  "red-flag-hunt": { maxScore: 1000, minDurationMs: 6000, maxDurationMs: 150000, maxEvents: 300 },
  "ransomware-recovery": { maxScore: 1000, minDurationMs: 6000, maxDurationMs: 150000, maxEvents: 300 },
  // Phase 6: Log Detective and Patch Rush are scored here (picks / pairs);
  // Packet Firewall sends one event per packet decision, so more events.
  "log-detective": { maxScore: 1000, minDurationMs: 6000, maxDurationMs: 150000, maxEvents: 300 },
  "packet-firewall": { maxScore: 1000, minDurationMs: 6000, maxDurationMs: 150000, maxEvents: 300 },
  "network-isolator": { maxScore: 1000, minDurationMs: 6000, maxDurationMs: 150000, maxEvents: 300 },
  "patch-rush": { maxScore: 1000, minDurationMs: 6000, maxDurationMs: 150000, maxEvents: 300 },
  // Phase 7: placements and the attack test happen in the browser; a win is 600+.
  "segment-the-plant": { maxScore: 1000, minDurationMs: 6000, maxDurationMs: 200000, maxEvents: 300 },
});

module.exports = { MINIGAMES, DEFAULT_LIMITS };
