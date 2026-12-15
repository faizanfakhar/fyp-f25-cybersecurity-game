const test = require("node:test");
const assert = require("node:assert/strict");
const { gameResults, newGamePlus } = require("../services/gameEnd");
const { defaultWorldState } = require("../services/encounterRules");
const { SCENARIOS } = require("../content/scenarios");
const { pickScenario } = require("../services/director");

test("results: stars per location, attacks blocked and the weakest attack type", () => {
  const w = defaultWorldState();
  w.completed = ["home-router-default", "home-parcel-smish"];
  w.stars = { "home-router-default": 3, "home-parcel-smish": 2 };
  w.typeStats = { wifi: { attempts: 2, blocked: 2 }, smishing: { attempts: 3, blocked: 1 }, vishing: { attempts: 1, blocked: 0 } };
  w.playMs = 123000;
  const r = gameResults(w, SCENARIOS);
  const home = r.locations.find((l) => l.id === "home");
  assert.deepEqual([home.stars, home.maxStars, home.blocked, home.total], [5, 12, 2, 4]);
  assert.equal(r.attacksBlocked, 3);
  assert.equal(r.attacksFaced, 6);
  assert.deepEqual(r.weakestType, { type: "vishing", blocked: 0, attempts: 1 });
  assert.equal(r.playMs, 123000);
  assert.equal(r.gameComplete, false);
});

test("results with nothing played have no weakest type", () => {
  assert.equal(gameResults(defaultWorldState(), SCENARIOS).weakestType, null);
});

test("New Game+ locks the city again on Hard but keeps upgrades, XP and best stars", () => {
  assert.ok(newGamePlus(defaultWorldState()).error);
  const w = { ...defaultWorldState(), gameComplete: true, upgrades: ["vpn"], xp: 900, stars: { a: 3 }, completed: ["a"], meters: { security: 10, money: 5, privacy: 0 } };
  const { world } = newGamePlus(w);
  assert.deepEqual(world.unlockedLocations, ["home", "street"]);
  assert.deepEqual(world.completed, []);
  assert.deepEqual(world.meters, { security: 100, money: 50000, privacy: 100 });
  assert.deepEqual(world.upgrades, ["vpn"]);
  assert.equal(world.xp, 900);
  assert.deepEqual(world.stars, { a: 3 });
  assert.equal(world.hard, true);
  assert.equal(world.ngPlus, 1);
  assert.equal(newGamePlus({ ...world, gameComplete: true }).world.ngPlus, 2);
});

test("the Director holds back a scenario until its `after` list is blocked", () => {
  const w = defaultWorldState();
  for (let i = 0; i < 30; i += 1) assert.notEqual(pickScenario(SCENARIOS, w, "plant").id, "plant-final-event");
  w.completed = ["plant-spear-phish", "plant-it-ot-pivot", "plant-hmi-tamper"];
  w.played = Object.fromEntries(w.completed.map((id) => [id, 1]));
  assert.equal(pickScenario(SCENARIOS, w, "plant").id, "plant-final-event");
});
