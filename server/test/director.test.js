const test = require("node:test");
const assert = require("node:assert/strict");
const { pickScenario, pickVariant, scenarioWeight, successRate } = require("../services/director");
const { defaultWorldState } = require("../services/encounterRules");

const sc = (id, attackType = "phishing", extra = {}) => ({
  id, location: "street", attackType, variants: [{ id: "a" }, { id: "b" }, { id: "c" }], flagWeights: {}, ...extra,
});
const POOL = [sc("s1", "phishing"), sc("s2", "vishing"), sc("s3", "skimming"), sc("h1", "smishing", { location: "home" })];
const world = (extra = {}) => ({ ...defaultWorldState(), ...extra });
const seq = (...values) => { let i = 0; return () => values[i++ % values.length]; };

test("only serves the requested location; null when it has none", () => {
  for (let i = 0; i < 20; i += 1) assert.equal(pickScenario(POOL, world(), "street", Math.random).location, "street");
  assert.equal(pickScenario(POOL, world(), "bank"), null);
});

test("never repeats the previous scenario when another exists", () => {
  const w = world({ lastScenarioId: "s1", played: { s1: 1, s2: 1, s3: 1 } });
  for (let i = 0; i < 50; i += 1) assert.notEqual(pickScenario(POOL, w, "street", Math.random).id, "s1");
  // A location with a single scenario still serves it.
  assert.equal(pickScenario(POOL, world({ lastScenarioId: "h1" }), "home").id, "h1");
});

test("prefers unplayed scenarios", () => {
  const w = world({ played: { s1: 3, s2: 1 } });
  for (let i = 0; i < 30; i += 1) assert.equal(pickScenario(POOL, w, "street", Math.random).id, "s3");
});

test("weights towards the attack types the player blocks least", () => {
  const w = world({
    played: { s1: 1, s2: 1, s3: 1 },
    typeStats: { phishing: { attempts: 10, blocked: 10 }, vishing: { attempts: 10, blocked: 0 }, skimming: { attempts: 10, blocked: 5 } },
  });
  assert.equal(successRate(w.typeStats, "vishing"), 0);
  assert.equal(successRate({}, "qr"), 0.5);
  assert.ok(scenarioWeight(POOL[1], w) > scenarioWeight(POOL[2], w));
  assert.ok(scenarioWeight(POOL[2], w) > scenarioWeight(POOL[0], w));
  const counts = { s1: 0, s2: 0, s3: 0 };
  for (let i = 0; i < 3000; i += 1) counts[pickScenario(POOL, w, "street", Math.random).id] += 1;
  assert.ok(counts.s2 > counts.s3 && counts.s3 > counts.s1, JSON.stringify(counts));
});

test("flag weights raise matching scenarios", () => {
  const mfa = sc("s4", "mfa-fatigue", { flagWeights: { "weak-password": 3 } });
  assert.equal(scenarioWeight(mfa, world({ flags: ["weak-password"] })), 3 * scenarioWeight(mfa, world()));
});

test("a knockout replay comes first", () => {
  const w = world({ replay: { street: "s2" }, lastScenarioId: "s2", played: { s2: 1 } });
  assert.equal(pickScenario(POOL, w, "street", Math.random).id, "s2");
});

test("variant differs from the last one seen", () => {
  const w = world({ lastVariant: { s1: "a" } });
  for (let i = 0; i < 30; i += 1) assert.notEqual(pickVariant(POOL[0], w, Math.random), "a");
  assert.equal(pickVariant(POOL[0], world(), seq(0)), "a");
});

test("a tutorial scenario comes first for a player new to the location", () => {
  const pool = [...POOL, sc("t1", "phishing", { tutorial: true })];
  for (let i = 0; i < 20; i += 1) assert.equal(pickScenario(pool, world(), "street", Math.random).id, "t1");
  // Once anything here has been played, normal rules apply again.
  const w = world({ played: { t1: 1 }, lastScenarioId: "t1" });
  for (let i = 0; i < 20; i += 1) assert.notEqual(pickScenario(pool, w, "street", Math.random).id, "t1");
});

test("a weak password from #4 makes MFA fatigue (#14) more likely", () => {
  const { SCENARIOS } = require("../content/scenarios");
  const bank = SCENARIOS.filter((x) => x.location === "bank");
  const count = (flags) => {
    let n = 0;
    let seed = 1;
    const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 2000; i += 1) if (pickScenario(bank, world({ flags }), "bank", rng).id === "bank-mfa-fatigue") n += 1;
    return n;
  };
  assert.ok(count(["weak-password"]) > count([]) * 1.6); // 1 in 4 → about 1 in 2
});

test("after every scenario is played, ones not yet blocked come first", () => {
  const pool = [sc("a"), sc("b"), sc("c")];
  const w = world({ played: { a: 1, b: 1, c: 1 }, completed: ["a", "b"], lastScenarioId: "a" });
  for (let i = 0; i < 20; i += 1) assert.equal(pickScenario(pool, w, "street", Math.random).id, "c");
  // …but never the one just finished if there is another.
  const w2 = world({ played: { a: 1, b: 1, c: 1 }, completed: ["a", "b"], lastScenarioId: "c" });
  assert.notEqual(pickScenario(pool, w2, "street", Math.random).id, "c");
});
