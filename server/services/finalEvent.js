// ============================================================
// services/finalEvent.js — the final coordinated attack (#28,
// defence type F). Pure, tested.
//
// Earlier attacks return at once. The player first puts the city's
// alerts in priority order, then handles each one, in that order,
// with the attack's own defence (Decision, Talk or mini-game) from
// the scenario + variant the step names. Everything runs under one
// timer that the server checks. Each step is judged with the normal
// evaluators, so no answer logic is repeated here.
//
// Encounter state (encounters/{id}.final):
//   { order: null | stepId[], index, results: [{ id, blocked, accuracy, reveal }],
//     talk: null | { nodeId, path }, stepStartedMs }
// ============================================================

const rules = require("./encounterRules");

/** Seconds of network slack on top of the timer before a step counts as late. */
const GRACE_MS = 5000;
/** Share of accuracy that comes from the priority order (the rest from the steps). */
const PRIORITY_WEIGHT = 0.4;

const emptyFinal = () => ({ order: null, index: 0, results: [], talk: null, stepStartedMs: null });

/** What the browser sees before it starts: alerts in a neutral order, no priorities. */
const publicFinal = (d) => rules.publicDefence({ defence: d });

/** The step's scenario as that variant plays it. lookup: id → scenario. */
const renderStep = (step, lookup) => {
  const scenario = lookup(step.scenario);
  if (!scenario) throw new Error(`Final event step ${step.id} names unknown scenario ${step.scenario}.`);
  return rules.renderScenario(scenario, step.variant);
};

/** The defence UI payload for one step (no answers). */
const publicStep = (d, stepId, lookup, talk = null) => {
  const step = d.steps.find((st) => st.id === stepId);
  const rendered = renderStep(step, lookup);
  const defence = rules.publicDefence(rendered);
  if (defence.type === "D") delete defence.recovery;
  if (defence.type === "T" && talk?.nodeId) defence.node = rules.publicTalkNode(rendered.defence, talk.nodeId);
  return {
    stepId,
    location: step.location,
    label: step.label,
    title: rendered.title,
    story: rendered.story,
    attackType: rendered.attackType,
    defence,
  };
};

const talkStart = (rendered) => (rendered.defence.type === "T" ? { nodeId: rendered.defence.start, path: [] } : null);

/** Fraction of step pairs the player ordered the same way as the answer. */
const priorityScore = (order, steps) => {
  const rank = Object.fromEntries(steps.map((st) => [st.id, st.priority]));
  let right = 0;
  let pairs = 0;
  for (let i = 0; i < order.length; i += 1) {
    for (let j = i + 1; j < order.length; j += 1) {
      pairs += 1;
      if (rank[order[i]] < rank[order[j]]) right += 1;
    }
  }
  return pairs ? right / pairs : 1;
};

/** Step 1: the priority order. Returns the new state and the first step's payload. */
const chooseOrder = (d, final, order, lookup, nowMs) => {
  if (final.order) return { error: "The order is already set." };
  const ids = d.steps.map((st) => st.id);
  if (!Array.isArray(order) || order.length !== ids.length || new Set(order).size !== ids.length || order.some((id) => !ids.includes(id))) {
    return { error: "Put every alert in order once." };
  }
  const first = d.steps.find((st) => st.id === order[0]);
  const next = { ...final, order, index: 0, results: [], talk: talkStart(renderStep(first, lookup)), stepStartedMs: nowMs };
  return { final: next, step: publicStep(d, order[0], lookup, next.talk) };
};

/** Record a finished step and move on. */
const advance = (d, final, evaluation, lookup, nowMs) => {
  const id = final.order[final.index];
  const results = [...final.results, { id, blocked: Boolean(evaluation.blocked), accuracy: evaluation.accuracy ?? 0, reveal: evaluation.reveal ?? null }];
  const index = final.index + 1;
  if (index >= final.order.length) return { final: { ...final, results, index, talk: null }, finished: true };
  const step = d.steps.find((st) => st.id === final.order[index]);
  const next = { ...final, results, index, talk: talkStart(renderStep(step, lookup)), stepStartedMs: nowMs };
  return { final: next, finished: false, step: publicStep(d, step.id, lookup, next.talk) };
};

/** The step being played, rendered. */
const currentStep = (d, final, lookup) => {
  if (!final.order || final.index >= final.order.length) return null;
  const step = d.steps.find((st) => st.id === final.order[final.index]);
  return { step, rendered: renderStep(step, lookup) };
};

/**
 * A Decision or Talk answer for the current step.
 * @returns {{ error } | { final, finished, step?, node? }}
 */
const respondStep = (d, final, body, lookup, nowMs) => {
  const cur = currentStep(d, final, lookup);
  if (!cur) return { error: "Choose the order first." };
  if (body.stepId !== cur.step.id) return { error: "That alert is not the one you are handling." };
  const sub = cur.rendered.defence;
  if (sub.type === "D") {
    const evaluation = rules.evaluateDecision(sub, body);
    if (evaluation.error) return evaluation;
    return advance(d, final, evaluation, lookup, nowMs);
  }
  if (sub.type === "T") {
    const out = rules.stepTalk(sub, final.talk, body);
    if (out.error) return out;
    if (out.done === false) return { final: { ...final, talk: out.talk }, finished: false, node: out.node };
    return advance(d, final, out, lookup, nowMs);
  }
  return { error: "This alert is a mini-game: send its result instead." };
};

/** A mini-game result for the current step; its clock started with the step. */
const miniGameStep = (d, final, body, lookup, nowMs) => {
  const cur = currentStep(d, final, lookup);
  if (!cur) return { error: "Choose the order first." };
  if (body.stepId !== cur.step.id) return { error: "That alert is not the one you are handling." };
  if (cur.rendered.defence.type !== "M") return { error: "This alert is not a mini-game." };
  const evaluation = rules.evaluateMiniGame(cur.rendered.defence, body, nowMs - (final.stepStartedMs ?? nowMs));
  if (evaluation.error) return evaluation;
  return advance(d, final, evaluation, lookup, nowMs);
};

/** True when the timer (plus slack) has run out. */
const timedOut = (d, startedMs, nowMs) => nowMs - startedMs > d.timerSec * 1000 + GRACE_MS;

/**
 * The verdict. Steps not reached in time count as breaches.
 * Blocked = every alert handled and blocked in time.
 */
const evaluateFinal = (d, final, { late = false } = {}) => {
  const order = final.order ?? [...d.steps].sort((a, b) => a.priority - b.priority).map((st) => st.id);
  const byId = Object.fromEntries(final.results.map((r) => [r.id, r]));
  const handled = d.steps.filter((st) => byId[st.id]);
  const blockedCount = handled.filter((st) => byId[st.id].blocked).length;
  const prio = final.order ? priorityScore(final.order, d.steps) : 0;
  const stepAccuracy = d.steps.reduce((a, st) => a + (byId[st.id]?.blocked ? byId[st.id].accuracy : 0), 0) / d.steps.length;
  const blocked = blockedCount === d.steps.length;
  return {
    blocked,
    accuracy: (1 - PRIORITY_WEIGHT) * stepAccuracy + PRIORITY_WEIGHT * prio,
    // A breach costs in proportion to the alerts that got through.
    damageScale: blocked ? 1 : Math.max(1 / d.steps.length, (d.steps.length - blockedCount) / d.steps.length),
    reveal: {
      final: {
        late,
        priorityScore: Math.round(prio * 100) / 100,
        yourOrder: final.order ?? [],
        bestOrder: [...d.steps].sort((a, b) => a.priority - b.priority).map((st) => st.id),
        steps: order.map((id) => {
          const st = d.steps.find((s) => s.id === id);
          const r = byId[id];
          return { id, label: st.label, location: st.location, priority: st.priority, why: st.why, outcome: r ? (r.blocked ? "blocked" : "breach") : "missed", reveal: r?.reveal ?? null };
        }),
      },
    },
  };
};

module.exports = {
  GRACE_MS,
  PRIORITY_WEIGHT,
  chooseOrder,
  currentStep,
  emptyFinal,
  evaluateFinal,
  miniGameStep,
  priorityScore,
  publicFinal,
  publicStep,
  renderStep,
  respondStep,
  timedOut,
};
