// ============================================================
// services/director.js — the Attack Director (GAME_PLAN §9).
// Pure: picks which scenario and which variant a location serves
// next, from the player's world state. Rules, in order:
//   1. a scenario queued for replay after a knockout comes first;
//      then a tutorial scenario if the player has played nothing here
//   2. never the scenario the player just finished (if there is another)
//   3. unplayed scenarios before played ones, then ones not yet
//      blocked (needed to unlock the next location) before done ones
//   4. weighted towards attack types the player blocks least often,
//      and by the scenario's flagWeights for flags the player carries
//   5. a variant other than the one they saw last time
// The caller checks that the location is unlocked.
// ============================================================

/** Blocked ÷ attempts for an attack type; 0.5 when never seen. */
const successRate = (typeStats, attackType) => {
  const s = typeStats?.[attackType];
  if (!s || !s.attempts) return 0.5;
  return s.blocked / s.attempts;
};

/** Weight of one candidate: weak attack types and matching flags count more. */
const scenarioWeight = (scenario, world) => {
  let w = 1 + 2 * (1 - successRate(world.typeStats, scenario.attackType));
  for (const flag of world.flags || []) {
    const factor = scenario.flagWeights?.[flag];
    if (typeof factor === "number") w *= factor;
  }
  return w;
};

/** Pick from items by weight. rng() returns [0, 1). */
const weightedPick = (items, weights, rng) => {
  const total = weights.reduce((a, b) => a + b, 0);
  if (!(total > 0)) return items[Math.floor(rng() * items.length)];
  let r = rng() * total;
  for (let i = 0; i < items.length; i += 1) {
    r -= weights[i];
    if (r < 0) return items[i];
  }
  return items[items.length - 1];
};

/**
 * @param {object[]} scenarios all scenarios (validated content)
 * @param {object} world normalized world state
 * @param {string} location
 * @param {() => number} rng
 * @returns {object|null} the scenario, or null when the location has none
 */
const pickScenario = (scenarios, world, location, rng = Math.random) => {
  // A scenario with `after` waits until those are blocked (#28 after #27).
  const done = world.completed || [];
  const pool = scenarios.filter((s) => s.location === location && (s.after || []).every((id) => done.includes(id)));
  if (pool.length === 0) return null;

  const replayId = world.replay?.[location];
  const replay = replayId && pool.find((s) => s.id === replayId);
  if (replay) return replay;

  const fresh = pool.every((s) => !world.played?.[s.id]);
  const tutorial = fresh && pool.find((s) => s.tutorial);
  if (tutorial) return tutorial;

  let candidates = pool.filter((s) => s.id !== world.lastScenarioId);
  if (candidates.length === 0) candidates = pool;
  const unplayed = candidates.filter((s) => !world.played?.[s.id]);
  if (unplayed.length > 0) candidates = unplayed;
  else {
    const unfinished = candidates.filter((s) => !(world.completed || []).includes(s.id));
    if (unfinished.length > 0) candidates = unfinished;
  }

  return weightedPick(candidates, candidates.map((s) => scenarioWeight(s, world)), rng);
};

/** A variant id, avoiding the last one this player saw for the scenario. */
const pickVariant = (scenario, world, rng = Math.random) => {
  const last = world.lastVariant?.[scenario.id];
  const options = scenario.variants.length > 1 ? scenario.variants.filter((v) => v.id !== last) : scenario.variants;
  return options[Math.floor(rng() * options.length)].id;
};

module.exports = { pickScenario, pickVariant, scenarioWeight, successRate, weightedPick };
