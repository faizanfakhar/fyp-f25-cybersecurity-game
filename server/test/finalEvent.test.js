// Final coordinated attack (#28): ordering, chaining through other
// scenarios' defences, the timer and the verdict.
const test = require("node:test");
const assert = require("node:assert/strict");
const fe = require("../services/finalEvent");
const rules = require("../services/encounterRules");
const { SCENARIO_BY_ID } = require("../content/scenarios");

const lookup = (id) => SCENARIO_BY_ID[id];
const final28 = (variant = "storm") => rules.renderScenario(SCENARIO_BY_ID["plant-final-event"], variant).defence;
const BEST = ["hospital", "bank", "phone"];

/** The answer that wins (or loses) the current step, from the content. */
function answer(d, final, win) {
  const { step, rendered } = fe.currentStep(d, final, lookup);
  const sub = rendered.defence;
  if (sub.type === "D") {
    const ids = sub.options.filter((o) => o.safe === win).map((o) => o.id);
    return { kind: "respond", body: { stepId: step.id, optionIds: sub.select === "one" ? ids.slice(0, 1) : ids } };
  }
  if (sub.type === "T") {
    const choices = sub.nodes[final.talk.nodeId].choices;
    const pick = choices.find((c) => c.end === (win ? "blocked" : "breach")) || choices.find((c) => c.next);
    return { kind: "respond", body: { stepId: step.id, nodeId: final.talk.nodeId, choiceId: pick.id } };
  }
  return {
    kind: "minigame",
    body: { stepId: step.id, gameId: sub.gameId, score: win ? 900 : 100, durationMs: 20000, events: [{ t: 1000, type: "cut" }] },
  };
}

/** Play every step; `wins` says which steps to win, by id. */
function playAll(d, order, wins) {
  let { final } = fe.chooseOrder(d, fe.emptyFinal(), order, lookup, 0);
  let now = 0;
  for (let guard = 0; guard < 30; guard += 1) {
    const id = final.order[final.index];
    const a = answer(d, final, wins[id] !== false);
    now += 30000;
    const out = a.kind === "respond" ? fe.respondStep(d, final, a.body, lookup, now) : fe.miniGameStep(d, final, a.body, lookup, now);
    assert.equal(out.error, undefined, out.error);
    final = out.final;
    if (out.finished) return final;
  }
  throw new Error("did not finish");
}

test("the public payload lists the alerts without priorities or reasons", () => {
  const pub = fe.publicFinal(final28());
  assert.deepEqual(pub.steps.map((s) => s.id), ["bank", "hospital", "phone"]); // neutral order
  const json = JSON.stringify(pub);
  assert.ok(!json.includes("priority"));
  assert.ok(!json.includes("Life safety"));
});

test("priority score counts the pairs put in the right order", () => {
  const steps = final28().steps;
  assert.equal(fe.priorityScore(BEST, steps), 1);
  assert.equal(fe.priorityScore(["phone", "bank", "hospital"], steps), 0);
  assert.equal(fe.priorityScore(["bank", "hospital", "phone"], steps), 2 / 3);
});

test("the order must name every alert once, and only once", () => {
  const d = final28();
  assert.ok(fe.chooseOrder(d, fe.emptyFinal(), ["hospital", "bank"], lookup, 0).error);
  assert.ok(fe.chooseOrder(d, fe.emptyFinal(), ["hospital", "bank", "bank"], lookup, 0).error);
  assert.ok(fe.chooseOrder(d, fe.emptyFinal(), ["hospital", "bank", "nope"], lookup, 0).error);
  const ok = fe.chooseOrder(d, fe.emptyFinal(), BEST, lookup, 0);
  assert.equal(ok.step.stepId, "hospital");
  assert.equal(ok.step.defence.type, "M"); // the hospital outbreak is Network Isolator
  assert.equal(ok.step.defence.gameId, "network-isolator");
  assert.ok(!JSON.stringify(ok.step).includes("passScore"));
  assert.ok(fe.chooseOrder(d, ok.final, BEST, lookup, 0).error, "the order is set once");
});

test("each variant chains real scenarios: mini-game, decision and talk steps", () => {
  const expected = { storm: ["M", "D", "T"], blackout: ["M", "D", "T"], payday: ["M", "D", "D"] };
  for (const [variant, types] of Object.entries(expected)) {
    const d = final28(variant);
    assert.deepEqual(d.steps.map((st) => fe.renderStep(st, lookup).defence.type), types, variant);
  }
});

test("steps must be answered in the chosen order", () => {
  const d = final28();
  const { final } = fe.chooseOrder(d, fe.emptyFinal(), BEST, lookup, 0);
  const wrong = fe.respondStep(d, final, { stepId: "bank", optionIds: ["deny"] }, lookup, 1000);
  assert.match(wrong.error, /not the one/);
  const notGame = fe.respondStep(d, final, { stepId: "hospital", optionIds: ["x"] }, lookup, 1000);
  assert.match(notGame.error, /mini-game/);
});

test("a mini-game step uses the step's own clock", () => {
  const d = final28();
  const { final } = fe.chooseOrder(d, fe.emptyFinal(), BEST, lookup, 100000);
  const body = { stepId: "hospital", gameId: "network-isolator", score: 900, durationMs: 20000, events: [] };
  // Only 5 s since this step started: a 20 s result is impossible.
  assert.match(fe.miniGameStep(d, final, body, lookup, 105000).error, /clock/);
  assert.equal(fe.miniGameStep(d, final, body, lookup, 125000).finished, false);
});

test("blocking every alert in the best order is a full block", () => {
  for (const variant of ["storm", "blackout", "payday"]) {
    const d = final28(variant);
    const final = playAll(d, BEST, {});
    const v = fe.evaluateFinal(d, final);
    assert.equal(v.blocked, true, variant);
    assert.equal(v.reveal.final.priorityScore, 1);
    assert.ok(v.accuracy > 0.9);
    assert.deepEqual(v.reveal.final.steps.map((s) => s.outcome), ["blocked", "blocked", "blocked"]);
    assert.ok(v.reveal.final.steps.every((s) => s.why));
  }
});

test("a wrong order still blocks if every alert is handled, but scores lower", () => {
  const d = final28();
  const v = fe.evaluateFinal(d, playAll(d, ["phone", "bank", "hospital"], {}));
  assert.equal(v.blocked, true);
  assert.equal(v.reveal.final.priorityScore, 0);
  assert.ok(v.accuracy <= 0.6 + 1e-9);
  assert.deepEqual(v.reveal.final.bestOrder, BEST);
});

test("one alert lost is a breach, with damage in proportion", () => {
  const d = final28();
  const v = fe.evaluateFinal(d, playAll(d, BEST, { bank: false }));
  assert.equal(v.blocked, false);
  assert.equal(v.damageScale, 1 / 3);
  assert.equal(v.reveal.final.steps.find((s) => s.id === "bank").outcome, "breach");
});

test("running out of time: what was not reached counts as missed", () => {
  const d = final28();
  const { final } = fe.chooseOrder(d, fe.emptyFinal(), BEST, lookup, 0);
  assert.equal(fe.timedOut(d, 0, d.timerSec * 1000), false);
  assert.equal(fe.timedOut(d, 0, d.timerSec * 1000 + fe.GRACE_MS + 1), true);
  const v = fe.evaluateFinal(d, final, { late: true });
  assert.equal(v.blocked, false);
  assert.equal(v.damageScale, 1);
  assert.deepEqual(v.reveal.final.steps.map((s) => s.outcome), ["missed", "missed", "missed"]);
  assert.equal(v.reveal.final.late, true);
});
