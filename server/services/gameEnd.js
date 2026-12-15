// ============================================================
// services/gameEnd.js — the end of the story: the results screen
// and New Game+. Pure, tested.
// ============================================================

const { LOCATIONS } = require("../content/locations");
const { START_METERS } = require("./encounterRules");

const toIso = (value) => (typeof value?.toDate === "function" ? value.toDate().toISOString() : value ?? null);

/**
 * Results screen: stars per location, meters, attacks blocked and the
 * attack type the player found hardest.
 */
const gameResults = (world, scenarios) => {
  const locations = LOCATIONS.map((loc) => {
    const required = scenarios.filter((s) => s.location === loc.id && s.required !== false);
    return {
      id: loc.id,
      name: loc.name,
      stars: required.reduce((sum, s) => sum + (world.stars?.[s.id] || 0), 0),
      maxStars: required.length * 3,
      blocked: required.filter((s) => world.completed.includes(s.id)).length,
      total: required.length,
    };
  });
  const stats = Object.entries(world.typeStats || {}).filter(([, s]) => s.attempts > 0);
  const attempts = stats.reduce((a, [, s]) => a + s.attempts, 0);
  const blocked = stats.reduce((a, [, s]) => a + s.blocked, 0);
  // Lowest block rate; on a tie, the one met most often.
  const weakest = [...stats].sort(([, a], [, b]) => a.blocked / a.attempts - b.blocked / b.attempts || b.attempts - a.attempts)[0];
  return {
    gameComplete: Boolean(world.gameComplete),
    finishedAt: toIso(world.finishedAt),
    locations,
    stars: locations.reduce((a, l) => a + l.stars, 0),
    maxStars: locations.reduce((a, l) => a + l.maxStars, 0),
    meters: world.meters,
    attacksBlocked: blocked,
    attacksFaced: attempts,
    weakestType: weakest ? { type: weakest[0], blocked: weakest[1].blocked, attempts: weakest[1].attempts } : null,
    playMs: world.playMs || 0,
    xp: world.xp || 0,
    ngPlus: world.ngPlus || 0,
  };
};

/**
 * Start New Game+: every location locks again and replays on Hard with
 * Cyber Sense off. Upgrades, XP, best stars and history stay.
 * @returns {{ error } | { world }}
 */
const newGamePlus = (world) => {
  if (!world.gameComplete) return { error: "Finish the story first." };
  return {
    world: {
      ...world,
      unlockedLocations: ["home", "street"],
      meters: { ...START_METERS },
      flags: [],
      completed: [],
      played: {},
      replay: {},
      open: {},
      lastScenarioId: null,
      gameComplete: false,
      finishedAt: null,
      ngPlus: (world.ngPlus || 0) + 1,
      hard: true,
    },
  };
};

module.exports = { gameResults, newGamePlus };
