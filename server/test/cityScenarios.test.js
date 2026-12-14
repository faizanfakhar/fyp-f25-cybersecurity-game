const test = require("node:test");
const assert = require("node:assert/strict");
const { SCENARIOS, loadScenarios } = require("../content/scenarios");
const { cityScenarioSchema } = require("../content/scenarioSchema");
const street = require("../content/scenarios/street");
const home = require("../content/scenarios/home");

const copy = (x) => JSON.parse(JSON.stringify(x));
const decision = () => copy(home[0]);
const talk = () => copy(street.find((s) => s.defence.type === "T"));
const issues = (raw) => {
  const r = cityScenarioSchema.safeParse(raw);
  return r.success ? [] : r.error.issues.map((i) => i.message);
};

test("all shipped scenarios validate, with unique ids and >= 3 variants", () => {
  assert.ok(SCENARIOS.length >= 4);
  assert.equal(new Set(SCENARIOS.map((s) => s.id)).size, SCENARIOS.length);
  for (const s of SCENARIOS) assert.ok(s.variants.length >= 3, s.id);
});

test("shipped content covers Decision, Talk and Investigation", () => {
  const types = new Set(SCENARIOS.map((s) => s.defence.type));
  for (const t of ["D", "T", "I"]) assert.ok(types.has(t), t);
});

test("a placeholder missing from a variant is rejected", () => {
  const s = decision();
  delete s.variants[1].vars.fee;
  assert.ok(issues(s).some((m) => m.includes('"fee"')));
});

test("options need a safe and an unsafe answer", () => {
  const s = decision();
  s.defence.options.forEach((o) => { o.safe = true; });
  assert.ok(issues(s).some((m) => m.includes("unsafe")));
  s.defence.options.forEach((o) => { o.safe = false; });
  assert.ok(issues(s).some((m) => m.includes("safe option")));
});

test("talk trees: unknown next, next+end, loops and no win are rejected", () => {
  let s = talk();
  s.defence.nodes.open.choices[0].next = "nowhere";
  assert.ok(issues(s).some((m) => m.includes("Unknown node")));

  s = talk();
  s.defence.nodes.open.choices[0].end = "blocked";
  assert.ok(issues(s).some((m) => m.includes("exactly one")));

  s = talk();
  s.defence.nodes.pressure.choices[1].next = "open";
  assert.ok(issues(s).some((m) => m.includes("loops")));

  s = talk();
  for (const node of Object.values(s.defence.nodes)) {
    for (const c of node.choices) if (c.end === "blocked") c.end = "breach";
  }
  assert.ok(issues(s).some((m) => m.includes("blocked")));
});

test("loader rejects a scenario filed under the wrong location", () => {
  assert.throws(() => loadScenarios({ street: [decision()] }), /location "home"/);
});

test("loader rejects duplicate ids", () => {
  assert.throws(() => loadScenarios({ home: [decision(), decision()] }), /Duplicate/);
});
