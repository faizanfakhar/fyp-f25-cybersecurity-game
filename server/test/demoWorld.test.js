const test = require("node:test");
const assert = require("node:assert/strict");

const { SCENARIOS } = require("../content/scenarios");
const { demoWorld } = require("../services/demoWorld");
const rules = require("../services/encounterRules");

test("demoWorld opens the chosen location and leaves it unplayed", () => {
  const world = demoWorld(SCENARIOS, "plant");
  assert.deepEqual(world.unlockedLocations, ["home", "street", "mail", "bank", "office", "hospital", "plant"]);
  assert.equal(world.completed.some((id) => id.startsWith("plant-")), false);
  for (const loc of ["home", "street", "mail", "bank", "office", "hospital"]) {
    assert.ok(rules.isLocationComplete(loc, SCENARIOS, world.completed), loc);
  }
  assert.ok(world.xp > 0);
  assert.equal(world.gameComplete, false);
  assert.deepEqual(world.meters, rules.defaultWorldState().meters);
  // A stored demo world survives normalisation unchanged.
  assert.deepEqual(rules.normalizeWorldState(world), world);
});

test("demoWorld for the bank completes Home, Street and Mail only", () => {
  const world = demoWorld(SCENARIOS, "bank");
  assert.deepEqual(world.unlockedLocations, ["home", "street", "mail", "bank"]);
  assert.ok(world.completed.every((id) => /^(home|street|mail)-/.test(id)));
});

test("demoWorld rejects an unknown location", () => {
  assert.throws(() => demoWorld(SCENARIOS, "moon"), /Unknown location/);
});
