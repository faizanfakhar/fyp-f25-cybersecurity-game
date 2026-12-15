const test = require("node:test");
const assert = require("node:assert/strict");
const { SCENARIOS, loadScenarios } = require("../content/scenarios");
const { cityScenarioSchema } = require("../content/scenarioSchema");
const street = require("../content/scenarios/street");
const home = require("../content/scenarios/home");

const copy = (x) => JSON.parse(JSON.stringify(x));
const decision = () => copy(home.find((s) => s.id === "home-parcel-smish"));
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

test("Home and Street hold scenarios 1–9 with all four defence types", () => {
  const numbers = SCENARIOS.filter((s) => ["home", "street"].includes(s.location)).map((s) => s.number).sort((a, b) => a - b);
  assert.deepEqual(numbers, [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const types = new Set(SCENARIOS.map((s) => s.defence.type));
  for (const t of ["D", "T", "I", "M"]) assert.ok(types.has(t), t);
  assert.equal(SCENARIOS.filter((s) => s.tutorial && s.location === "home").length, 1);
});

test("every debrief has 2–4 red flags and a real-life action; no real brands", () => {
  const banned = /\b(paypal|google|gmail|facebook|whatsapp|apple|iphone|samsung|microsoft|windows|hbl|meezan|ubl|mcb|jazzcash|easypaisa|tcs|leopards)\b/i;
  for (const s of SCENARIOS) {
    assert.ok(s.debrief.redFlags.length >= 2 && s.debrief.redFlags.length <= 4, s.id);
    assert.ok(s.debrief.action.length > 20, s.id);
    assert.ok(!banned.test(JSON.stringify(s)), `${s.id} names a real brand`);
  }
});

test("loader rejects a mini-game scenario with an unknown game", () => {
  const m = copy(SCENARIOS.find((s) => s.defence.type === "M"));
  m.defence.gameId = "tetris";
  assert.throws(() => loadScenarios({ home: [m] }), /unknown mini-game/);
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

test("Nexus Corp holds 17–20 and City Hospital 21–24 with the four Phase 6 mini-games", () => {
  const at = (loc) => SCENARIOS.filter((s) => s.location === loc).map((s) => s.number).sort((a, b) => a - b);
  assert.deepEqual(at("office"), [17, 18, 19, 20]);
  assert.deepEqual(at("hospital"), [21, 22, 23, 24]);
  const games = SCENARIOS.filter((s) => s.defence.type === "M").map((s) => s.defence.gameId);
  for (const g of ["log-detective", "packet-firewall", "network-isolator", "patch-rush"]) assert.ok(games.includes(g), g);
});

const byId = (id) => copy(SCENARIOS.find((s) => s.id === id));

test("log lines must be time|level|source|user|event in every variant", () => {
  const s = byId("office-siem-triage");
  s.variants[2].vars.l4 = "10:05:00|info|opened the handbook";
  assert.ok(issues(s).some((m) => m.includes("line-4")));
  const t = byId("office-siem-triage");
  t.defence.hunt.kind = "email";
  assert.ok(issues(t).some((m) => m.includes("logs")));
});

test("Patch Rush content: every flaw needs a known fix, distinct ids, and enough fixes", () => {
  let s = byId("hospital-pump-firmware");
  s.defence.match.flaws[0].fix = "nowhere";
  assert.ok(issues(s).some((m) => m.includes("Unknown fix")));
  s = byId("hospital-pump-firmware");
  s.defence.match.fixes = s.defence.match.fixes.slice(0, 3);
  assert.ok(issues(s).some((m) => m.includes("Unknown fix") || m.includes("every flaw")));
  s = byId("hospital-pump-firmware");
  delete s.defence.match;
  assert.ok(issues(s).some((m) => m.includes("match content")));
  s = byId("office-brute-force");
  s.defence.match = byId("hospital-pump-firmware").defence.match;
  assert.ok(issues(s).some((m) => m.includes("Only matching games")));
});

const plantSource = () => require("../content/scenarios/plant").map((s) => JSON.parse(JSON.stringify(s)));
const shipped = () => {
  const sources = {};
  for (const f of ["home", "street", "mail", "bank", "office", "hospital"]) sources[f] = require(`../content/scenarios/${f}`);
  return sources;
};

test("the Power Plant holds 25–28: hard Red-Flag Hunt, Segment the Plant, the HMI check and the final event", () => {
  const plant = SCENARIOS.filter((s) => s.location === "plant").sort((a, b) => a.number - b.number);
  assert.deepEqual(plant.map((s) => s.number), [25, 26, 27, 28]);
  const [phish, pivot, hmi, finale] = plant;
  assert.equal(phish.defence.gameId, "red-flag-hunt");
  assert.equal(phish.defence.params.level, 3); // played on Hard
  assert.equal(pivot.defence.gameId, "segment-the-plant");
  assert.equal(hmi.defence.type, "I");
  // Mismatched pairs are evidence on both sides; matching pairs are not.
  const ev = Object.fromEntries(hmi.defence.hotspots.map((h) => [h.id, h.evidence]));
  assert.equal(ev["hmi-speed"] && ev["gauge-speed"] && ev["hmi-flow"] && ev["gauge-flow"], true);
  assert.equal(ev["hmi-pressure"] || ev["gauge-pressure"] || ev["hmi-temp"] || ev["gauge-temp"], false);
  assert.equal(hmi.defence.decision.options.find((o) => o.safe).id, "trip");
  assert.equal(finale.defence.type, "F");
  assert.deepEqual(finale.after, ["plant-spear-phish", "plant-it-ot-pivot", "plant-hmi-tamper"]);
  for (const s of plant) assert.ok(s.variants.length >= 3);
  // Non-operational: no real controller brands or protocol names.
  const json = JSON.stringify(plant);
  for (const word of ["Siemens", "Modbus", "DNP3", "Schneider", "Rockwell", "S7"]) assert.ok(!json.includes(word), word);
});

test("final event steps must name a D, T or M scenario and one of its variants", () => {
  const bad = (mutate, pattern) => {
    const plant = plantSource();
    mutate(plant.find((s) => s.id === "plant-final-event"));
    assert.throws(() => loadScenarios({ ...shipped(), plant }), pattern);
  };
  bad((s) => { s.variants[0].vars.bs = "no-such-scenario"; }, /unknown scenario "no-such-scenario"/);
  bad((s) => { s.variants[0].vars.ps = "street-atm-skimmer"; }, /steps must be D, T or M/);
  bad((s) => { s.variants[0].vars.hv = "basement"; }, /no variant "basement"/);
  bad((s) => { s.defence.steps[1].priority = 1; }, /Priorities must be 1..n/);
  bad((s) => { s.after = ["plant-nope"]; }, /waits for unknown scenario/);
});
