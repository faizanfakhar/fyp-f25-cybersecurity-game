// Runs the real worldService against the in-memory Firestore fake.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { Timestamp } = require("firebase-admin/firestore");
const { db, store } = require("./helpers/fakeFirestore");

require.cache[path.resolve(__dirname, "../services/firebaseAdmin.js")] = {
  id: "fake", filename: "fake", loaded: true, exports: { db, auth: {} },
};
const svc = require("../services/worldService");
const { SCENARIOS, SCENARIO_BY_ID } = require("../content/scenarios");
const rules = require("../services/encounterRules");

const UID = "u1";
const user = () => store.get(`users/${UID}`);
const enc = (id) => store.get(`encounters/${id}`);
// Pretend the encounter began `ms` ago.
const age = (id, ms) => { enc(id).startedAt = Timestamp.fromMillis(Date.now() - ms); };

test.beforeEach(() => {
  store.clear();
  store.set(`users/${UID}`, { totalScore: 0, level: 1 });
});

/** Arm, begin and win (or lose) whatever the Director serves at a location. */
async function play(location, win = true, ms = 5000) {
  const { encounter } = await svc.nextEncounter(UID, location);
  const begun = await svc.beginEncounter(UID, encounter.id);
  age(encounter.id, ms);
  const { defence } = begun;
  const scenario = SCENARIOS.find((s) => s.id === encounter.scenarioId);
  const d = scenario.defence;
  if (defence.type === "D") {
    const ids = d.options.filter((o) => o.safe === win).map((o) => o.id);
    return svc.respond(UID, encounter.id, { optionIds: d.select === "one" ? ids.slice(0, 1) : ids });
  }
  if (defence.type === "M") {
    age(encounter.id, 30000);
    return svc.submitMiniGame(UID, encounter.id, {
      gameId: d.gameId,
      score: win ? d.passScore : d.passScore - 1,
      durationMs: 25000,
      events: [{ t: 1000, type: "step" }],
      // Red-Flag Hunt is scored on the server from the marked segments.
      ...(d.hunt ? { picks: win ? d.hunt.segments.filter((g) => g.flag).map((g) => g.id) : [] } : {}),
      // Patch Rush is scored on the server from the pairs made.
      ...(d.match ? { pairs: win ? d.match.flaws.map((f) => ({ flaw: f.id, fix: f.fix })) : [] } : {}),
    });
  }
  if (defence.type === "I") {
    return svc.respond(UID, encounter.id, {
      flagged: d.hotspots.filter((h) => h.evidence).map((h) => h.id),
      decisionId: d.decision.options.find((o) => o.safe === win).id,
    });
  }
  if (defence.type === "F") return playFinal(encounter.id, scenario, win);
  // Talk: take the first choice that ends the way we want, or move on.
  let node = defence.node;
  for (;;) {
    const choices = d.nodes[node.id].choices;
    const end = choices.find((c) => c.end === (win ? "blocked" : "breach"));
    const pick = end || choices.find((c) => c.next);
    const out = await svc.respond(UID, encounter.id, { nodeId: node.id, choiceId: pick.id });
    if (out.done) return out;
    node = out.node;
  }
}

test("world state starts with Home and the Street open and full meters", async () => {
  const w = await svc.getWorldState(UID);
  assert.deepEqual(w.unlockedLocations, ["home", "street"]);
  assert.deepEqual(w.meters, { security: 100, money: 50000, privacy: 100 });
  assert.equal(w.locations.find((l) => l.id === "home").total, 4);
  assert.equal(w.locations.find((l) => l.id === "street").total, 5);
});

test("locked locations get no encounter", async () => {
  await assert.rejects(svc.nextEncounter(UID, "bank"), { status: 403 });
});

test("the open encounter is returned again until it is finished", async () => {
  const a = await svc.nextEncounter(UID, "street");
  const b = await svc.nextEncounter(UID, "street");
  assert.equal(a.encounter.id, b.encounter.id);
  assert.equal(a.encounter.status, "armed");
  assert.ok(!JSON.stringify(a).includes('"safe"'));
});

test("answers are rejected before begin and the clock starts at begin", async () => {
  const { encounter } = await svc.nextEncounter(UID, "home");
  await assert.rejects(svc.respond(UID, encounter.id, { optionIds: ["report"] }), { status: 409 });
  assert.equal(enc(encounter.id).startedAt, null);
  await svc.beginEncounter(UID, encounter.id);
  assert.ok(enc(encounter.id).startedAt);
});

test("other players cannot touch an encounter", async () => {
  store.set("users/u2", { totalScore: 0 });
  const { encounter } = await svc.nextEncounter(UID, "home");
  await assert.rejects(svc.beginEncounter("u2", encounter.id), { status: 403 });
});

test("a new player's first Home encounter is the tutorial scenario", async () => {
  const { encounter } = await svc.nextEncounter(UID, "home");
  assert.equal(encounter.scenarioId, "home-parcel-smish");
});

test("a block awards stars and XP once, and finishing is idempotent", async () => {
  const out = await play("home", true, 5000);
  assert.equal(out.done, true);
  assert.equal(out.result.outcome, "blocked");
  assert.equal(out.result.stars, 3);
  assert.equal(out.result.xp, 60);
  assert.equal(user().totalScore, 60);
  assert.deepEqual(user().worldState.stars, { "home-parcel-smish": 3 });
  assert.ok(out.result.debrief.reveal.options.some((o) => o.safe));

  const again = await svc.respond(UID, out.result.encounterId, { optionIds: ["report"] });
  assert.equal(again.alreadyDone, true);
  assert.equal(user().totalScore, 60);
  // (Replays earning only improvements is covered in encounterRules.test.js.)
});

test("a breach lowers the meters and sets the scenario's flags", async () => {
  const out = await play("home", false);
  assert.equal(out.result.outcome, "breach");
  assert.equal(out.result.stars, 0);
  assert.deepEqual(user().worldState.meters, { security: 85, money: 38000, privacy: 85 });
  assert.deepEqual(user().worldState.flags, ["leaked-card"]);
  assert.equal(user().worldState.typeStats.smishing.attempts, 1);
});

test("Security Health at 0 is a knockout that replays the same scenario", async () => {
  // Home serves the tutorial SMS first (Security −15) for a new player.
  store.set(`users/${UID}`, { totalScore: 0, worldState: { meters: { security: 10, money: 50000, privacy: 100 } } });
  const out = await play("home", false);
  assert.equal(out.result.knockedOut, true);
  assert.equal(user().worldState.meters.security, 50);
  const { encounter } = await svc.nextEncounter(UID, "home");
  assert.equal(encounter.scenarioId, out.result.scenarioId);
});

test("blocking every Home and Street scenario unlocks the Mail Centre, not before", async () => {
  for (let i = 0; i < 4; i += 1) await play("home", true);
  let last;
  for (let i = 0; i < 4; i += 1) {
    last = await play("street", true);
    assert.deepEqual(last.result.newlyUnlocked, []);
  }
  last = await play("street", true);
  assert.deepEqual(last.result.newlyUnlocked, ["mail"]);
  const w = await svc.getWorldState(UID);
  assert.ok(w.unlockedLocations.includes("mail"));
  assert.equal((await svc.nextEncounter(UID, "mail")).encounter.location, "mail");
});

test("blocking the Mail Centre's three scenarios opens SecureBank", async () => {
  // Everything at Home and on the Street is done already.
  const done = SCENARIOS.filter((s) => ["home", "street"].includes(s.location)).map((s) => s.id);
  store.set(`users/${UID}`, { totalScore: 0, worldState: { completed: done } });
  let last;
  for (let i = 0; i < 3; i += 1) last = await play("mail", true);
  assert.deepEqual(last.result.newlyUnlocked, ["bank"]);
});

test("an opened attachment leads into Ransomware Recovery; recovering softens the breach", async () => {
  const done = SCENARIOS.filter((s) => ["home", "street"].includes(s.location)).map((s) => s.id);
  const reach = async () => {
    let { encounter } = await svc.nextEncounter(UID, "mail");
    while (encounter.scenarioId !== "mail-invoice-exe") {
      await play("mail", true);
      ({ encounter } = await svc.nextEncounter(UID, "mail"));
    }
    await svc.beginEncounter(UID, encounter.id);
    return encounter;
  };
  const recover = (id, score) => svc.submitMiniGame(UID, id, { gameId: "ransomware-recovery", score, durationMs: 20000, events: [] });
  const ageRecovery = (id) => { enc(id).recovery.startedAt = Timestamp.fromMillis(Date.now() - 30000); };

  store.set(`users/${UID}`, { totalScore: 0, worldState: { completed: done } });
  let encounter = await reach();
  const step = await svc.respond(UID, encounter.id, { optionIds: ["open"] });
  assert.equal(step.done, false);
  assert.equal(step.recovery.gameId, "ransomware-recovery");
  assert.equal("passScore" in step.recovery, false); // never sent early
  // A reload resumes in the recovery game; answering again is refused.
  assert.equal((await svc.beginEncounter(UID, encounter.id)).defence.recovery.gameId, "ransomware-recovery");
  await assert.rejects(svc.respond(UID, encounter.id, { optionIds: ["call"] }), { status: 400 });
  ageRecovery(encounter.id);
  const contained = await recover(encounter.id, 800);
  assert.equal(contained.result.outcome, "contained");
  assert.equal(contained.result.stars, 0);
  assert.equal(contained.result.meterDelta.security, -12); // −30 × 0.4
  assert.deepEqual(contained.result.flagsAdded, []);
  assert.equal(contained.result.debrief.reveal.recovery.recovered, true);

  store.clear();
  store.set(`users/${UID}`, { totalScore: 0, worldState: { completed: done } });
  encounter = await reach();
  await svc.respond(UID, encounter.id, { optionIds: ["open"] });
  ageRecovery(encounter.id);
  const lost = await recover(encounter.id, 100);
  assert.equal(lost.result.outcome, "breach");
  assert.equal(lost.result.meterDelta.security, -30);
  assert.deepEqual(lost.result.flagsAdded, ["malware-infected"]);
});

test("Red-Flag Hunt is scored on the server from the marked segments", async () => {
  const done = SCENARIOS.filter((s) => ["home", "street"].includes(s.location)).map((s) => s.id);
  store.set(`users/${UID}`, { totalScore: 0, worldState: { completed: done } });
  let { encounter } = await svc.nextEncounter(UID, "mail");
  while (encounter.scenarioId !== "mail-phishing-inbox") {
    await play("mail", true);
    ({ encounter } = await svc.nextEncounter(UID, "mail"));
  }
  const begun = await svc.beginEncounter(UID, encounter.id);
  assert.ok(begun.defence.hunt.segments.every((g) => !("flag" in g) && !("why" in g)));
  age(encounter.id, 30000);
  const body = { gameId: "red-flag-hunt", score: 1000, durationMs: 20000, events: [] };
  await assert.rejects(svc.submitMiniGame(UID, encounter.id, body), { status: 400 }); // no picks
  // Two hits out of six and two false alarms: (2 − 1) / 6 → 167, a breach despite the claimed 1000.
  const out = await svc.submitMiniGame(UID, encounter.id, { ...body, picks: ["from", "link", "context", "help"] });
  assert.equal(out.result.debrief.reveal.score, 167);
  assert.equal(out.result.outcome, "breach");
  assert.equal(out.result.debrief.reveal.hunt.segments.find((g) => g.id === "link").flag, true);
});

test("a talk can resume after a refresh at the node it reached", async () => {
  // Play Street scenarios until the Director serves the call (order is random).
  let { encounter } = await svc.nextEncounter(UID, "street");
  while (encounter.defenceType !== "T") {
    await play("street", true); // finishes the open encounter
    ({ encounter } = await svc.nextEncounter(UID, "street"));
  }
  assert.equal(encounter.defenceType, "T");
  const begun = await svc.beginEncounter(UID, encounter.id);
  const step = await svc.respond(UID, encounter.id, { nodeId: begun.defence.node.id, choiceId: "go-on" });
  assert.equal(step.done, false);
  const resumed = await svc.beginEncounter(UID, encounter.id);
  assert.equal(resumed.defence.node.id, "pressure");
});

test("a mini-game scenario is judged from its result summary", async () => {
  // Play Home until the router (M) comes up.
  let { encounter } = await svc.nextEncounter(UID, "home");
  while (encounter.defenceType !== "M") {
    await play("home", true);
    ({ encounter } = await svc.nextEncounter(UID, "home"));
  }
  await svc.beginEncounter(UID, encounter.id);
  age(encounter.id, 30000);
  const body = { gameId: SCENARIOS.find((s) => s.id === encounter.scenarioId).defence.gameId, score: 999999, durationMs: 25000, events: [] };
  await assert.rejects(svc.submitMiniGame(UID, encounter.id, body), { status: 400 });
  const out = await svc.submitMiniGame(UID, encounter.id, { ...body, score: 900 });
  assert.equal(out.result.outcome, "blocked");
  assert.equal(out.result.debrief.reveal.passScore, 600);
});

test("mini-game results are refused for non mini-game encounters", async () => {
  const { encounter } = await svc.nextEncounter(UID, "home");
  await svc.beginEncounter(UID, encounter.id);
  await assert.rejects(
    svc.submitMiniGame(UID, encounter.id, { gameId: "router-setup", score: 1, durationMs: 20000, events: [] }),
    { status: 400 }
  );
});

test("Nexus Corp's four scenarios open City Hospital, whose four open the Power Plant", async () => {
  const done = SCENARIOS.filter((s) => ["home", "street", "mail", "bank"].includes(s.location)).map((s) => s.id);
  store.set(`users/${UID}`, { totalScore: 0, worldState: { completed: done } });
  let last;
  for (let i = 0; i < 4; i += 1) last = await play("office", true);
  assert.deepEqual(last.result.newlyUnlocked, ["hospital"]);
  for (let i = 0; i < 4; i += 1) last = await play("hospital", true);
  assert.deepEqual(last.result.newlyUnlocked, ["plant"]);
});

/** Serve scenarios at a location until `scenarioId` comes up, winning the others. */
async function serve(location, scenarioId, before) {
  const done = SCENARIOS.filter((s) => before.includes(s.location)).map((s) => s.id);
  store.set(`users/${UID}`, { totalScore: 0, worldState: { completed: done } });
  let { encounter } = await svc.nextEncounter(UID, location);
  while (encounter.scenarioId !== scenarioId) {
    await play(location, true);
    ({ encounter } = await svc.nextEncounter(UID, location));
  }
  return encounter;
}

test("Patch Rush is scored on the server from the pairs; the fix key never reaches the browser", async () => {
  const encounter = await serve("hospital", "hospital-pump-firmware", ["home", "street", "mail", "bank", "office"]);
  const begun = await svc.beginEncounter(UID, encounter.id);
  const { match } = begun.defence;
  assert.ok(match.flaws.every((f) => !("fix" in f) && !("why" in f)));
  assert.equal(match.fixes.length, 7); // 5 real + 2 decoys
  assert.equal(JSON.stringify(begun).includes("passScore"), false);
  age(encounter.id, 30000);
  const body = { gameId: "patch-rush", score: 1000, durationMs: 20000, events: [] };
  await assert.rejects(svc.submitMiniGame(UID, encounter.id, body), { status: 400 }); // no pairs
  await assert.rejects(svc.submitMiniGame(UID, encounter.id, { ...body, pairs: [{ flaw: "x", fix: "fw-update" }] }), { status: 400 });
  // 3 right, 2 wrong: (3 − 1) / 5 → 400, a breach despite the claimed 1000.
  const pairs = [
    { flaw: "old-firmware", fix: "fw-update" },
    { flaw: "default-pass", fix: "new-pass" },
    { flaw: "flat-network", fix: "segment" },
    { flaw: "plain-data", fix: "unplug-pumps" },
    { flaw: "unsupported-os", fix: "password-sticker" },
  ];
  const out = await svc.submitMiniGame(UID, encounter.id, { ...body, pairs });
  assert.equal(out.result.debrief.reveal.score, 400);
  assert.equal(out.result.outcome, "breach");
  const plain = out.result.debrief.reveal.match.flaws.find((f) => f.id === "plain-data");
  assert.equal(plain.correct, false);
  assert.match(plain.fix, /encrypted/);
});

test("Log Detective is scored on the server from the marked log lines", async () => {
  const encounter = await serve("office", "office-siem-triage", ["home", "street", "mail", "bank"]);
  const begun = await svc.beginEncounter(UID, encounter.id);
  assert.equal(begun.defence.hunt.kind, "logs");
  assert.ok(begun.defence.hunt.segments.every((g) => !("flag" in g) && !("why" in g) && g.text.split("|").length === 5));
  age(encounter.id, 30000);
  const picks = ["line-2", "line-3", "line-5", "line-6", "line-8"];
  const out = await svc.submitMiniGame(UID, encounter.id, { gameId: "log-detective", score: 0, durationMs: 20000, events: [], picks });
  assert.equal(out.result.outcome, "blocked");
  assert.equal(out.result.debrief.reveal.score, 1000);
  assert.equal(out.result.debrief.reveal.hunt.kind, "logs");
});

/** The final event (#28): best order, then each step with its own defence. */
async function playFinal(encounterId, scenario, win, order = ["hospital", "bank", "phone"]) {
  const d = rules.renderScenario(scenario, enc(encounterId).variantId).defence;
  let out = await svc.respond(UID, encounterId, { order });
  for (let guard = 0; guard < 30; guard += 1) {
    if (out.done) return out;
    const stepId = enc(encounterId).final.order[enc(encounterId).final.index];
    const st = d.steps.find((x) => x.id === stepId);
    const sub = rules.renderScenario(SCENARIO_BY_ID[st.scenario], st.variant).defence;
    if (sub.type === "D") {
      const ids = sub.options.filter((o) => o.safe === win).map((o) => o.id);
      out = await svc.respond(UID, encounterId, { stepId, optionIds: sub.select === "one" ? ids.slice(0, 1) : ids });
    } else if (sub.type === "T") {
      const nodeId = enc(encounterId).final.talk.nodeId;
      const choices = sub.nodes[nodeId].choices;
      const pick = choices.find((c) => c.end === (win ? "blocked" : "breach")) || choices.find((c) => c.next);
      out = await svc.respond(UID, encounterId, { stepId, nodeId, choiceId: pick.id });
    } else {
      enc(encounterId).final.stepStartedMs = Date.now() - 30000;
      out = await svc.submitMiniGame(UID, encounterId, {
        stepId, gameId: sub.gameId, score: win ? 900 : 100, durationMs: 25000, events: [{ t: 1000, type: "cut" }],
      });
    }
  }
  throw new Error("final event did not finish");
}

test("the Power Plant opens after the hospital; the final event waits for #25-27", async () => {
  for (const loc of ["home", "street", "mail", "bank", "office", "hospital"]) {
    for (let i = 0; i < 8 && (await svc.getWorldState(UID)).locations.find((l) => l.id === loc).completed < SCENARIOS.filter((s) => s.location === loc).length; i += 1) {
      await play(loc);
    }
  }
  const w = await svc.getWorldState(UID);
  assert.ok(w.unlockedLocations.includes("plant"));
  const served = [];
  for (let i = 0; i < 3; i += 1) {
    const { encounter } = await svc.nextEncounter(UID, "plant");
    served.push(encounter.scenarioId);
    assert.notEqual(encounter.scenarioId, "plant-final-event", "#28 before #25-27");
    await play("plant");
  }
  assert.deepEqual(served.sort(), ["plant-hmi-tamper", "plant-it-ot-pivot", "plant-spear-phish"]);
  const { encounter } = await svc.nextEncounter(UID, "plant");
  assert.equal(encounter.scenarioId, "plant-final-event");
  assert.equal(encounter.staging.trigger, "enter");
});

test("start to finish: every location, the final event, results and New Game+", async () => {
  const order = ["home", "street", "mail", "bank", "office", "hospital", "plant"];
  let finalResult = null;
  for (const loc of order) {
    for (let i = 0; i < 10; i += 1) {
      const progress = (await svc.getWorldState(UID)).locations.find((l) => l.id === loc);
      if (progress.completed === progress.total) break;
      const out = await play(loc);
      if (out.result.scenarioId === "plant-final-event") finalResult = out.result;
    }
  }
  assert.ok(finalResult, "the final event was played");
  assert.equal(finalResult.outcome, "blocked");
  assert.equal(finalResult.gameComplete, true);
  assert.deepEqual(finalResult.debrief.reveal.final.steps.map((s) => s.outcome), ["blocked", "blocked", "blocked"]);

  const results = await svc.getResults(UID);
  assert.equal(results.gameComplete, true);
  assert.ok(results.finishedAt);
  assert.equal(results.locations.length, 7);
  assert.ok(results.locations.every((l) => l.blocked === l.total && l.total > 0));
  assert.equal(results.attacksBlocked, 28);
  assert.ok(results.playMs > 0);
  assert.deepEqual(results.meters, user().worldState.meters);

  // New Game+: locked again, Hard mini-games, no Cyber Sense; upgrades and XP stay.
  const xp = user().worldState.xp;
  const ng = await svc.startNewGamePlus(UID);
  assert.deepEqual(ng.unlockedLocations, ["home", "street"]);
  assert.equal(ng.ngPlus, 1);
  assert.equal(ng.hard, true);
  assert.equal(ng.gameComplete, false);
  assert.equal(user().worldState.xp, xp);
  const { encounter } = await svc.nextEncounter(UID, "home");
  const begun = await svc.beginEncounter(UID, encounter.id);
  assert.equal(begun.cyberSense, false);
  if (begun.defence.type === "M") assert.equal(begun.defence.params.level, 3);
});

test("New Game+ needs a finished story", async () => {
  await assert.rejects(svc.startNewGamePlus(UID), { status: 409 });
});

test("final event: a late answer turns the rest into breaches", async () => {
  const w = rules.defaultWorldState();
  w.completed = SCENARIOS.filter((s) => s.id !== "plant-final-event").map((s) => s.id);
  w.played = Object.fromEntries(w.completed.map((id) => [id, 1]));
  store.set(`users/${UID}`, { totalScore: 0, level: 1, worldState: w });
  const { encounter } = await svc.nextEncounter(UID, "plant");
  assert.equal(encounter.scenarioId, "plant-final-event");
  const begun = await svc.beginEncounter(UID, encounter.id);
  assert.equal(begun.defence.type, "F");
  assert.ok(!JSON.stringify(begun).includes("priority"));
  await assert.rejects(svc.respond(UID, encounter.id, { timeout: true }), { status: 400 }); // clock still running
  const first = await svc.respond(UID, encounter.id, { order: ["hospital", "bank", "phone"] });
  assert.equal(first.done, false);
  assert.equal(first.step.stepId, "hospital");
  age(encounter.id, 400000); // past 300 s + grace
  const out = await svc.respond(UID, encounter.id, { stepId: "bank", optionIds: ["deny"] });
  assert.equal(out.done, true);
  assert.equal(out.result.outcome, "breach");
  assert.equal(out.result.gameComplete, false);
  assert.equal(out.result.debrief.reveal.final.late, true);
});
