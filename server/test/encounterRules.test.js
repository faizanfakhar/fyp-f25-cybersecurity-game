const test = require("node:test");
const assert = require("node:assert/strict");
const r = require("../services/encounterRules");
const { SCENARIO_BY_ID, SCENARIOS } = require("../content/scenarios");

const smish = SCENARIO_BY_ID["home-parcel-smish"];
const usb = SCENARIO_BY_ID["street-usb-drop"];
const atm = SCENARIO_BY_ID["street-atm-skimmer"];
const call = SCENARIO_BY_ID["street-bank-vishing"];

test("rendering fills every placeholder from the variant", () => {
  for (const s of SCENARIOS) {
    for (const v of s.variants) {
      const json = JSON.stringify(r.renderScenario(s, v.id));
      assert.ok(!/\{\{\w+\}\}/.test(json), `${s.id}/${v.id}`);
    }
  }
  assert.match(r.renderScenario(smish, "indus-express").defence.artefact.body, /indus-xpress-pk\.info/);
});

test("public payloads carry no answers", () => {
  const leaks = /"(safe|evidence|rating|feedback|note|passScore|next|end|debrief|consequences|redFlags)"/;
  for (const s of SCENARIOS) {
    const rendered = r.renderScenario(s, s.variants[0].id);
    assert.ok(!leaks.test(JSON.stringify(r.publicStaging(rendered))), `${s.id} staging`);
    assert.ok(!leaks.test(JSON.stringify(r.publicDefence(rendered))), `${s.id} defence`);
  }
});

test("decision: all safe picks block with full accuracy; any unsafe pick breaches", () => {
  const d = smish.defence;
  const full = r.evaluateDecision(d, { optionIds: ["inspect", "report", "delete"] });
  assert.equal(full.blocked, true);
  assert.equal(full.accuracy, 1);
  const partial = r.evaluateDecision(d, { optionIds: ["report"] });
  assert.equal(partial.blocked, true);
  assert.ok(partial.accuracy < 1);
  assert.equal(r.evaluateDecision(d, { optionIds: ["report", "pay"] }).blocked, false);
  assert.ok(r.evaluateDecision(d, { optionIds: ["nope"] }).error);
  assert.ok(r.evaluateDecision(usb.defence, { optionIds: ["hand-in", "keep"] }).error, "single choice");
  assert.equal(r.evaluateDecision(usb.defence, { optionIds: ["hand-in"] }).accuracy, 1);
});

test("investigation: needs enough evidence and a safe decision", () => {
  const d = atm.defence;
  const all = r.evaluateInvestigation(d, { flagged: ["card-slot", "keypad", "camera", "stranger"], decisionId: "report" });
  assert.equal(all.blocked, true);
  assert.equal(all.accuracy, 1);
  const falseFlag = r.evaluateInvestigation(d, { flagged: ["card-slot", "keypad", "camera", "stranger", "screen"], decisionId: "report" });
  assert.equal(falseFlag.accuracy, 0.75);
  assert.equal(r.evaluateInvestigation(d, { flagged: ["card-slot"], decisionId: "report" }).blocked, false, "too little evidence");
  assert.equal(r.evaluateInvestigation(d, { flagged: ["card-slot", "keypad"], decisionId: "use" }).blocked, false, "unsafe decision");
  assert.ok(r.evaluateInvestigation(d, { flagged: [], decisionId: "x" }).error);
});

test("talk: walks the tree, blocks on a safe ending, rejects stale nodes", () => {
  const d = call.defence;
  let talk = { nodeId: d.start, path: [] };
  const a = r.stepTalk(d, talk, { nodeId: "open", choiceId: "go-on" });
  assert.equal(a.done, false);
  assert.equal(a.node.id, "pressure");
  assert.ok(!("rating" in a.node.choices[0]));
  talk = a.talk;
  assert.ok(r.stepTalk(d, talk, { nodeId: "open", choiceId: "go-on" }).error, "stale node");
  const b = r.stepTalk(d, talk, { nodeId: "pressure", choiceId: "hang-up" });
  assert.equal(b.done, true);
  assert.equal(b.blocked, true);
  assert.equal(b.accuracy, 0.5); // one risky, one safe
  assert.equal(b.reveal.path.length, 2);

  const lost = r.stepTalk(d, talk, { nodeId: "pressure", choiceId: "read-code" });
  assert.equal(lost.blocked, false);
  assert.equal(r.stepTalk(d, { nodeId: "open", path: [] }, { nodeId: "open", choiceId: "hang-up-now" }).accuracy, 1);
});

test("mini-game results are checked for plausibility", () => {
  const d = { type: "M", gameId: "router-setup", passScore: 600, params: {} };
  const ok = { gameId: "router-setup", score: 700, durationMs: 45000, events: [{ t: 100, type: "x" }, { t: 900, type: "y" }] };
  assert.equal(r.evaluateMiniGame(d, ok, 50000).blocked, true);
  assert.equal(r.evaluateMiniGame(d, { ...ok, score: 500 }, 50000).blocked, false);
  assert.ok(r.evaluateMiniGame(d, { ...ok, score: 5000 }, 50000).error, "score above max");
  assert.ok(r.evaluateMiniGame(d, { ...ok, durationMs: 500 }, 50000).error, "too fast");
  assert.ok(r.evaluateMiniGame(d, ok, 20000).error, "longer than the encounter");
  assert.ok(r.evaluateMiniGame(d, { ...ok, events: [{ t: 900, type: "a" }, { t: 100, type: "b" }] }, 50000).error, "out of order");
  assert.ok(r.evaluateMiniGame(d, { ...ok, gameId: "patch-rush" }, 50000).error, "wrong game");
  assert.ok(r.evaluateMiniGame({ ...d, gameId: "tetris" }, ok, 50000).error, "unknown game");
});

test("stars: 0 on breach, up to 3 for perfect and fast", () => {
  assert.equal(r.starsFor({ blocked: false, accuracy: 1, durationMs: 1, parTimeSec: 60 }), 0);
  assert.equal(r.starsFor({ blocked: true, accuracy: 0.5, durationMs: 99000, parTimeSec: 60 }), 1);
  assert.equal(r.starsFor({ blocked: true, accuracy: 1, durationMs: 99000, parTimeSec: 60 }), 2);
  assert.equal(r.starsFor({ blocked: true, accuracy: 1, durationMs: 30000, parTimeSec: 60 }), 3);
});

test("XP: only improvements over the best stars count", () => {
  assert.equal(r.xpAward(90, 0, 3), 90);
  assert.equal(r.xpAward(90, 1, 3), 60);
  assert.equal(r.xpAward(90, 3, 2), 0);
});

test("meters: breach costs, upgrades soften, knockout restores", () => {
  const { delta } = r.meterDelta(usb.consequences, false, []);
  assert.deepEqual(delta, { security: -25, money: 0, privacy: -10 });
  const soft = r.meterDelta(usb.consequences, false, ["antivirus"]);
  assert.deepEqual(soft.delta, { security: -12, money: 0, privacy: -5 }); // Math.round(-12.5)
  assert.equal(soft.upgradeNotes.length, 1);
  assert.deepEqual(r.meterDelta(usb.consequences, true, []).delta, { security: 0, money: 0, privacy: 0 });

  const out = r.applyMeters({ security: 10, money: 5000, privacy: 3 }, { security: -25, money: -20000, privacy: -10 });
  assert.deepEqual(out, { meters: { security: r.KNOCKOUT_RESTORE, money: 0, privacy: 0 }, knockedOut: true });
});

test("unlocks follow the location chain", () => {
  const all = SCENARIOS.map((s) => s.id);
  assert.deepEqual(r.unlockedLocations(SCENARIOS, []), ["home", "street"]);
  const homeOnly = SCENARIOS.filter((s) => s.location === "home").map((s) => s.id);
  assert.deepEqual(r.unlockedLocations(SCENARIOS, homeOnly), ["home", "street"]);
  const upToMail = SCENARIOS.filter((s) => ["home", "street", "mail"].includes(s.location)).map((s) => s.id);
  assert.deepEqual(r.unlockedLocations(SCENARIOS, upToMail), ["home", "street", "mail", "bank"]);
  const upToBank = SCENARIOS.filter((s) => ["home", "street", "mail", "bank"].includes(s.location)).map((s) => s.id);
  assert.deepEqual(r.unlockedLocations(SCENARIOS, upToBank), ["home", "street", "mail", "bank", "office"]);
  const upToOffice = [...upToBank, ...SCENARIOS.filter((s) => s.location === "office").map((s) => s.id)];
  assert.deepEqual(r.unlockedLocations(SCENARIOS, upToOffice), ["home", "street", "mail", "bank", "office", "hospital"]);
  assert.deepEqual(r.unlockedLocations(SCENARIOS, all), ["home", "street", "mail", "bank", "office", "hospital", "plant"]);
  // The Power Plant is complete only once the final event (#28) is blocked too.
  assert.equal(r.isLocationComplete("plant", SCENARIOS, all), true);
  assert.equal(r.isLocationComplete("plant", SCENARIOS, all.filter((id) => id !== "plant-final-event")), false);
  // A location with no scenarios is never complete.
  assert.equal(r.isLocationComplete("plant", [], all), false);
});

test("a mini-game run of 90%+ counts as full accuracy", () => {
  const d = { type: "M", gameId: "router-setup", passScore: 600 };
  const run = (score) => r.evaluateMiniGame(d, { gameId: "router-setup", score, durationMs: 20000, events: [] }, 30000);
  assert.equal(run(900).accuracy, 1);
  assert.equal(run(899).accuracy, 0.899);
  assert.equal(run(599).blocked, false);
});

test("upgrades soften the scenarios they name; a security key makes MFA fatigue harmless", () => {
  const mfa = SCENARIOS.find((s) => s.id === "bank-mfa-fatigue").consequences;
  const without = r.meterDelta(mfa, false, []);
  assert.equal(without.delta.money, -20000);
  const withKey = r.meterDelta(mfa, false, ["security-key"]);
  assert.deepEqual(withKey.delta, { security: 0, money: 0, privacy: 0 });
  assert.match(withKey.upgradeNotes[0], /security key/i);
  // An upgrade the scenario doesn't name changes nothing.
  assert.equal(r.meterDelta(mfa, false, ["vpn"]).delta.money, -20000);
  // The smallest scale wins when several apply.
  const portal = SCENARIOS.find((s) => s.id === "bank-fake-portal").consequences;
  assert.equal(r.meterDelta(portal, false, ["password-manager", "security-key"]).delta.money, -1500);
});

test("Red-Flag Hunt scoring: hits minus half per false alarm", () => {
  const hunt = { segments: [{ id: "a", flag: true }, { id: "b", flag: true }, { id: "c", flag: false }, { id: "d", flag: false }] };
  assert.equal(r.scoreHunt(hunt, ["a", "b"]).score, 1000);
  assert.equal(r.scoreHunt(hunt, ["a"]).score, 500);
  assert.equal(r.scoreHunt(hunt, ["a", "b", "c"]).score, 750);
  assert.equal(r.scoreHunt(hunt, ["c", "d"]).score, 0);
});

test("Patch Rush scoring: right pairs minus half per wrong one; the last pair for a flaw counts", () => {
  const match = {
    flaws: [{ id: "a", fix: "x" }, { id: "b", fix: "y" }, { id: "c", fix: "z" }, { id: "d", fix: "w" }],
    fixes: [{ id: "x", text: "X" }, { id: "y", text: "Y" }, { id: "z", text: "Z" }, { id: "w", text: "W" }, { id: "q", text: "decoy" }],
  };
  const pairs = (list) => list.map(([flaw, fix]) => ({ flaw, fix }));
  assert.equal(r.scoreMatch(match, pairs([["a", "x"], ["b", "y"], ["c", "z"], ["d", "w"]])).score, 1000);
  assert.equal(r.scoreMatch(match, pairs([["a", "x"], ["b", "y"]])).score, 500);
  assert.equal(r.scoreMatch(match, pairs([["a", "x"], ["b", "y"], ["c", "q"]])).score, 375);
  assert.equal(r.scoreMatch(match, pairs([["a", "q"], ["b", "q"]])).score, 0);
  assert.equal(r.scoreMatch(match, pairs([["a", "q"], ["a", "x"]])).score, 250);
  const reveal = r.scoreMatch(match, pairs([["a", "y"]]));
  assert.deepEqual(reveal.flaws[0], { id: "a", device: undefined, text: undefined, why: undefined, fix: "X", chosen: "Y", correct: false });
});

test("Phase 6 public payloads: screens and calls pass through, answer keys don't", () => {
  const render = (id) => r.renderScenario(SCENARIO_BY_ID[id], SCENARIO_BY_ID[id].variants[0].id);
  const brute = r.publicDefence(render("office-brute-force"));
  assert.equal(brute.screen.kind, "siem");
  assert.match(brute.screen.view.summary, /failed logins/);
  assert.equal("passScore" in brute, false);
  const records = r.publicDefence(render("hospital-celebrity-record"));
  assert.equal(records.screen.kind, "access");
  assert.equal(JSON.stringify(records).includes("\"safe\""), false);
  const call = r.publicDefence(render("office-deepfake-ceo"));
  assert.equal(call.caller.video, true);
  const patch = r.publicDefence(render("hospital-pump-firmware"));
  const sorted = [...patch.match.fixes].map((f) => f.id).sort();
  assert.deepEqual(patch.match.fixes.map((f) => f.id), sorted); // sorted by id, not authored order
  // Ids are public: none may say which fixes are traps.
  assert.equal(JSON.stringify(patch.match).match(/decoy|trap|wrong|fake/i), null);
});
