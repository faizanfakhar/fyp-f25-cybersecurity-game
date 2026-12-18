// ============================================================
// services/demoWorld.js — a world state for demos and testing:
// every required scenario of the locations before `nextLocation`
// counts as blocked once (2 stars), so `nextLocation` is open and
// unplayed. Used only by scripts/demoWorld.js (Admin SDK, run by a
// developer); no route exposes it.
// ============================================================

const { LOCATIONS } = require("../content/locations");
const rules = require("./encounterRules");

const DEMO_STARS = 2;

/**
 * @param {object[]} scenarios all scenarios
 * @param {string} nextLocation the location left open to play, e.g. "plant"
 * @returns {object} a complete worldState
 */
const demoWorld = (scenarios, nextLocation) => {
  const index = LOCATIONS.findIndex((l) => l.id === nextLocation);
  if (index < 0) throw new Error(`Unknown location "${nextLocation}". Use one of: ${LOCATIONS.map((l) => l.id).join(", ")}`);
  const before = new Set(LOCATIONS.slice(0, index).map((l) => l.id));
  // Home and the Street both open at the start; "street" leaves Home done.
  const done = scenarios.filter((s) => before.has(s.location) && s.required !== false);

  const world = rules.defaultWorldState();
  world.completed = done.map((s) => s.id);
  world.unlockedLocations = rules.unlockedLocations(scenarios, world.completed);
  for (const s of done) {
    world.stars[s.id] = DEMO_STARS;
    world.played[s.id] = 1;
    world.lastVariant[s.id] = s.variants[0].id;
    const t = world.typeStats[s.attackType] || { attempts: 0, blocked: 0 };
    world.typeStats[s.attackType] = { attempts: t.attempts + 1, blocked: t.blocked + 1 };
    world.xp += rules.xpForStars(s.consequences.success.xp, DEMO_STARS);
  }
  return world;
};

module.exports = { DEMO_STARS, demoWorld };
