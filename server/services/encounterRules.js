// ============================================================
// services/encounterRules.js — pure CyberCity rules, no Firebase:
//   world state defaults, variant rendering, player-safe payloads
//   (no answers), evaluation of each defence type, stars, meter
//   consequences, XP and location unlocks. Unit tested.
// ============================================================

const { LOCATIONS } = require("../content/locations");
const { MINIGAMES } = require("../content/minigames");

const START_METERS = Object.freeze({ security: 100, money: 50000, privacy: 100 });
const KNOCKOUT_RESTORE = 50; // Security Health after it hits 0
const MAX_TALK_STEPS = 12;

// ── World state ──────────────────────────────────────────────

const defaultWorldState = () => ({
  version: 1,
  unlockedLocations: ["home", "street"],
  meters: { ...START_METERS },
  upgrades: [],
  flags: [],
  stars: {}, // scenarioId → best stars (1–3)
  completed: [], // scenarioIds blocked at least once
  played: {}, // scenarioId → times finished
  typeStats: {}, // attackType → { attempts, blocked }
  lastScenarioId: null,
  lastVariant: {}, // scenarioId → variantId
  replay: {}, // location → scenarioId to serve next (after a knockout)
  open: {}, // location → open encounter id
  xp: 0,
  playMs: 0, // time spent in encounters (begin → verdict)
  gameComplete: false, // the final coordinated attack was blocked
  finishedAt: null,
  ngPlus: 0, // New Game+ runs started
  hard: false, // New Game+: mini-games on Hard, Cyber Sense off
});

/** Fill in anything missing from a stored world state. */
const normalizeWorldState = (stored) => {
  const base = defaultWorldState();
  if (!stored || typeof stored !== "object") return base;
  return {
    ...base,
    ...stored,
    meters: { ...base.meters, ...(stored.meters || {}) },
  };
};

// ── Variants ─────────────────────────────────────────────────

const fill = (str, vars) => str.replace(/\{\{(\w+)\}\}/g, (m, name) => (name in vars ? vars[name] : m));

/** Deep copy of value with every {{var}} in its strings filled in. */
const renderDeep = (value, vars) => {
  if (typeof value === "string") return fill(value, vars);
  if (Array.isArray(value)) return value.map((v) => renderDeep(v, vars));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, renderDeep(v, vars)]));
  }
  return value;
};

/** The scenario as one variant plays it (variants list removed). */
const renderScenario = (scenario, variantId) => {
  const variant = scenario.variants.find((v) => v.id === variantId) || scenario.variants[0];
  const { variants, ...rest } = scenario;
  return { ...renderDeep(rest, variant.vars), variantId: variant.id };
};

// ── Player-safe payloads ─────────────────────────────────────

/** Sent when an encounter is armed: how it starts, never how to beat it. */
const publicStaging = (rendered) => ({
  scenarioId: rendered.id,
  number: rendered.number,
  title: rendered.title,
  location: rendered.location,
  attackType: rendered.attackType,
  defenceType: rendered.defence.type,
  staging: rendered.staging,
  hint: rendered.hint,
});

const publicOptions = (options) => options.map(({ id, text }) => ({ id, text }));

const publicTalkNode = (defence, nodeId) => {
  const node = defence.nodes[nodeId];
  return {
    id: nodeId,
    speaker: node.speaker,
    text: node.text,
    timerSec: node.timerSec ?? null,
    timeoutChoice: node.timeoutChoice ?? null,
    choices: node.choices.map(({ id, text }) => ({ id, text })),
  };
};

/** Sent when the encounter begins: what the defence UI needs, no answers. */
const publicDefence = (rendered) => {
  const d = rendered.defence;
  switch (d.type) {
    case "D":
      return {
        type: "D",
        prompt: d.prompt,
        artefact: d.artefact ?? null,
        screen: d.screen ?? null,
        select: d.select,
        options: publicOptions(d.options),
      };
    case "T":
      return { type: "T", caller: d.caller, node: publicTalkNode(d, d.start) };
    case "F":
      // Final event: the alerts in a neutral order, without priorities or reasons.
      return {
        type: "F",
        prompt: d.prompt,
        alert: d.alert,
        timerSec: d.timerSec,
        steps: [...d.steps].sort((a, b) => a.id.localeCompare(b.id)).map(({ id, location, label }) => ({ id, location, label })),
      };
    case "I":
      return {
        type: "I",
        target: d.target,
        prompt: d.prompt,
        hotspots: d.hotspots.map(({ id, label, offset, prop }) => ({ id, label, offset, prop: prop ?? null })),
        decision: { prompt: d.decision.prompt, options: publicOptions(d.decision.options) },
      };
    case "M":
      return {
        type: "M",
        gameId: d.gameId,
        prompt: d.prompt,
        params: d.params,
        screen: d.screen ?? null,
        // Segments only: which ones are warning signs is judged here.
        hunt: d.hunt ? { kind: d.hunt.kind, header: d.hunt.header, segments: d.hunt.segments.map(({ id, text }) => ({ id, text })) } : null,
        // Flaws and fixes only, fixes sorted by id: which fix goes where is judged here.
        match: d.match
          ? {
              flaws: d.match.flaws.map(({ id, device, text }) => ({ id, device, text })),
              fixes: [...d.match.fixes].sort((a, b) => a.id.localeCompare(b.id)).map(({ id, text }) => ({ id, text })),
            }
          : null,
      };
    default:
      throw new Error(`Unknown defence type ${d.type}`);
  }
};

// ── Evaluation ───────────────────────────────────────────────
// Each returns { blocked, accuracy (0..1), reveal } or { error }.
// `reveal` is the answer key the debrief may now show.

const unique = (ids) => [...new Set(ids)];

const evaluateDecision = (defence, { optionIds }) => {
  const picked = unique(optionIds || []);
  if (picked.length === 0) return { error: "Choose at least one option." };
  if (defence.select === "one" && picked.length !== 1) return { error: "Choose exactly one option." };
  const byId = Object.fromEntries(defence.options.map((o) => [o.id, o]));
  if (picked.some((id) => !byId[id])) return { error: "Unknown option." };

  const safeTotal = defence.options.filter((o) => o.safe).length;
  const safePicked = picked.filter((id) => byId[id].safe).length;
  const unsafePicked = picked.length - safePicked;
  const blocked = unsafePicked === 0 && safePicked >= defence.minSafe;
  const accuracy = blocked ? (defence.select === "one" ? 1 : safePicked / safeTotal) : 0;
  return {
    blocked,
    accuracy,
    reveal: {
      picked,
      options: defence.options.map(({ id, text, safe, feedback }) => ({ id, text, safe, feedback, picked: picked.includes(id) })),
    },
  };
};

const evaluateInvestigation = (defence, { flagged, decisionId }) => {
  const flags = unique(flagged || []);
  const byId = Object.fromEntries(defence.hotspots.map((h) => [h.id, h]));
  if (flags.some((id) => !byId[id])) return { error: "Unknown hotspot." };
  const decision = defence.decision.options.find((o) => o.id === decisionId);
  if (!decision) return { error: "Choose what to do." };

  const evidence = defence.hotspots.filter((h) => h.evidence);
  const found = flags.filter((id) => byId[id].evidence).length;
  const wrong = flags.length - found;
  const minEvidence = defence.minEvidence ?? Math.ceil(evidence.length / 2);
  const blocked = decision.safe && found >= minEvidence;
  const accuracy = blocked ? Math.max(0, (found - wrong) / evidence.length) : 0;
  return {
    blocked,
    accuracy,
    reveal: {
      found,
      evidenceTotal: evidence.length,
      hotspots: defence.hotspots.map(({ id, label, evidence: isEvidence, note }) => ({ id, label, evidence: isEvidence, note, flagged: flags.includes(id) })),
      decision: defence.decision.options.map(({ id, text, safe, feedback }) => ({ id, text, safe, feedback, picked: id === decisionId })),
    },
  };
};

/**
 * One step of a Talk tree.
 * @param {{ nodeId: string, path: object[] }} talk where the talk is now
 * @returns {{ error } | { done: false, talk, node } | { done: true, blocked, accuracy, reveal, talk }}
 */
const stepTalk = (defence, talk, { nodeId, choiceId }) => {
  if (nodeId !== talk.nodeId) return { error: "That part of the conversation is over." };
  const node = defence.nodes[talk.nodeId];
  const choice = node?.choices.find((c) => c.id === choiceId);
  if (!choice) return { error: "Unknown choice." };

  const path = [...talk.path, { nodeId: talk.nodeId, choiceId, rating: choice.rating }];
  if (choice.next && path.length < MAX_TALK_STEPS) {
    const next = { nodeId: choice.next, path };
    return { done: false, talk: next, node: publicTalkNode(defence, choice.next), feedback: null };
  }
  const blocked = choice.end === "blocked";
  const safe = path.filter((p) => p.rating === "safe").length;
  return {
    done: true,
    blocked,
    accuracy: blocked ? safe / path.length : 0,
    talk: { nodeId: null, path },
    reveal: {
      path: path.map((p) => {
        const n = defence.nodes[p.nodeId];
        const c = n.choices.find((x) => x.id === p.choiceId);
        return { said: n.text, answered: c.text, rating: c.rating, feedback: c.feedback };
      }),
    },
  };
};

/**
 * Check a mini-game result summary for plausibility, then score it.
 * @param {number} serverElapsedMs time since the encounter began, measured by the server
 */
const GREAT_RUN = 0.9;

/**
 * Red-Flag Hunt is scored on the server from the segments the player
 * marked: hits minus half a point per false alarm, over all warning signs.
 */
const scoreHunt = (hunt, picks = []) => {
  const picked = new Set(picks);
  const flags = hunt.segments.filter((g) => g.flag);
  const hits = flags.filter((g) => picked.has(g.id)).length;
  const falseAlarms = hunt.segments.filter((g) => !g.flag && picked.has(g.id)).length;
  const raw = (hits - 0.5 * falseAlarms) / flags.length;
  return {
    score: Math.round(1000 * Math.min(1, Math.max(0, raw))),
    hits,
    falseAlarms,
    segments: hunt.segments.map(({ id, text, flag, why }) => ({ id, text, flag, why: why ?? null, picked: picked.has(id) })),
  };
};

/**
 * Patch Rush is scored on the server from the pairs the player made:
 * right pairs minus half a point per wrong one, over all flaws. A flaw
 * paired twice counts once (the last pair wins).
 */
const scoreMatch = (match, pairs = []) => {
  const chosen = new Map();
  for (const p of pairs) chosen.set(p.flaw, p.fix);
  let right = 0;
  let wrong = 0;
  for (const f of match.flaws) {
    if (!chosen.has(f.id)) continue;
    if (chosen.get(f.id) === f.fix) right += 1;
    else wrong += 1;
  }
  const raw = (right - 0.5 * wrong) / match.flaws.length;
  const fixText = Object.fromEntries(match.fixes.map((x) => [x.id, x.text]));
  return {
    score: Math.round(1000 * Math.min(1, Math.max(0, raw))),
    right,
    wrong,
    flaws: match.flaws.map(({ id, device, text, fix, why }) => ({
      id, device, text, why,
      fix: fixText[fix],
      chosen: chosen.has(id) ? fixText[chosen.get(id)] ?? null : null,
      correct: chosen.get(id) === fix,
    })),
  };
};

const evaluateMiniGame = (defence, result, serverElapsedMs) => {
  const limits = MINIGAMES[defence.gameId];
  if (!limits) return { error: "Unknown mini-game." };
  if (result.gameId !== defence.gameId) return { error: "Result is for a different mini-game." };
  const { durationMs, events = [] } = result;
  let { score } = result;
  let huntReveal = null;
  if (defence.hunt) {
    if (!Array.isArray(result.picks)) return { error: "Send the segments you marked." };
    if (result.picks.some((id) => !defence.hunt.segments.some((g) => g.id === id))) return { error: "Unknown segment." };
    huntReveal = scoreHunt(defence.hunt, result.picks);
    score = huntReveal.score; // the client's own score is ignored
  }
  let matchReveal = null;
  if (defence.match) {
    if (!Array.isArray(result.pairs)) return { error: "Send the pairs you made." };
    const flawIds = new Set(defence.match.flaws.map((f) => f.id));
    const fixIds = new Set(defence.match.fixes.map((f) => f.id));
    if (result.pairs.some((p) => !flawIds.has(p.flaw) || !fixIds.has(p.fix))) return { error: "Unknown flaw or fix." };
    matchReveal = scoreMatch(defence.match, result.pairs);
    score = matchReveal.score; // the client's own score is ignored
  }
  if (!Number.isInteger(score) || score < 0 || score > limits.maxScore) return { error: "Impossible score." };
  if (!Number.isFinite(durationMs) || durationMs < limits.minDurationMs || durationMs > limits.maxDurationMs) {
    return { error: "Impossible duration." };
  }
  // The game cannot have lasted longer than the encounter (2 s slack for latency).
  if (durationMs > serverElapsedMs + 2000) return { error: "Duration does not match the server's clock." };
  if (!Array.isArray(events) || events.length > limits.maxEvents) return { error: "Too many events." };
  let last = 0;
  for (const e of events) {
    if (!e || !Number.isFinite(e.t) || e.t < last || e.t > durationMs) return { error: "Events are out of order." };
    last = e.t;
  }
  const blocked = score >= defence.passScore;
  // A great run (90%+) earns the accuracy star: game scores include
  // a time bonus, so a flawless player rarely hits exactly the max.
  const great = score >= GREAT_RUN * limits.maxScore;
  return {
    blocked,
    accuracy: great ? 1 : Math.min(1, score / limits.maxScore),
    reveal: {
      score,
      passScore: defence.passScore,
      maxScore: limits.maxScore,
      ...(huntReveal ? { hunt: { kind: defence.hunt.kind, hits: huntReveal.hits, falseAlarms: huntReveal.falseAlarms, segments: huntReveal.segments } } : {}),
      ...(matchReveal ? { match: { right: matchReveal.right, wrong: matchReveal.wrong, flaws: matchReveal.flaws } } : {}),
    },
  };
};

/**
 * The recovery mini-game after an unsafe Decision (#11). Always a breach;
 * recovering scales the failure meters by recovery.failureScale.
 * @param {object} decisionReveal the Decision's reveal, kept for the debrief
 */
const evaluateRecovery = (recovery, result, serverElapsedMs, decisionReveal) => {
  const game = evaluateMiniGame({ type: "M", gameId: recovery.gameId, passScore: recovery.passScore }, result, serverElapsedMs);
  if (game.error) return game;
  return {
    blocked: false,
    accuracy: 0,
    recovered: game.blocked,
    damageScale: game.blocked ? recovery.failureScale : 1,
    reveal: { ...decisionReveal, recovery: { ...game.reveal, recovered: game.blocked } },
  };
};

// ── Stars, consequences, XP ──────────────────────────────────

/** 0 on a breach; else 1, +1 for full accuracy, +1 for beating par time. */
const starsFor = ({ blocked, accuracy, durationMs, parTimeSec }) => {
  if (!blocked) return 0;
  let stars = 1;
  if (accuracy >= 0.999) stars += 1;
  if (durationMs <= parTimeSec * 1000) stars += 1;
  return stars;
};

const xpForStars = (baseXp, stars) => Math.round((baseXp * Math.max(0, Math.min(3, stars))) / 3);

/** XP for this result: only improvement over the best earlier stars counts. */
const xpAward = (baseXp, previousStars, stars) =>
  Math.max(0, xpForStars(baseXp, stars) - xpForStars(baseXp, previousStars || 0));

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/**
 * Meter changes for a result, with any owned upgrade softening a breach.
 * @returns {{ delta, upgradeNotes: string[] }}
 */
const meterDelta = (consequences, blocked, upgrades = [], extraScale = 1) => {
  const base = blocked ? consequences.success.meters || {} : consequences.failure.meters;
  const delta = { security: base.security || 0, money: base.money || 0, privacy: base.privacy || 0 };
  const upgradeNotes = [];
  if (!blocked) {
    let scale = extraScale;
    for (const [upgrade, mod] of Object.entries(consequences.upgrades || {})) {
      if (upgrades.includes(upgrade)) {
        scale = Math.min(scale, mod.failureScale);
        upgradeNotes.push(mod.note);
      }
    }
    for (const k of Object.keys(delta)) if (delta[k] < 0) delta[k] = Math.round(delta[k] * scale) || 0;
  }
  return { delta, upgradeNotes };
};

/** Apply a delta; Security Health at 0 is a knockout (restored to KNOCKOUT_RESTORE). */
const applyMeters = (meters, delta) => {
  const next = {
    security: clamp(meters.security + delta.security, 0, 100),
    money: Math.max(0, meters.money + delta.money),
    privacy: clamp(meters.privacy + delta.privacy, 0, 100),
  };
  const knockedOut = next.security === 0;
  if (knockedOut) next.security = KNOCKOUT_RESTORE;
  return { meters: next, knockedOut };
};

// ── Unlocks ──────────────────────────────────────────────────

/** A location is complete when every required scenario in it has been blocked once. */
const isLocationComplete = (locationId, scenarios, completed) => {
  const required = scenarios.filter((s) => s.location === locationId && s.required !== false);
  return required.length > 0 && required.every((s) => completed.includes(s.id));
};

/** Every location whose requirements are met (always includes the starting two). */
const unlockedLocations = (scenarios, completed) => {
  const open = [];
  for (const loc of LOCATIONS) {
    if (loc.requires.every((id) => open.includes(id) && isLocationComplete(id, scenarios, completed))) open.push(loc.id);
  }
  return open;
};

/** Per-location progress for the HUD / map. */
const locationProgress = (scenarios, completed, unlocked) =>
  LOCATIONS.map((loc) => {
    const required = scenarios.filter((s) => s.location === loc.id && s.required !== false);
    return {
      id: loc.id,
      name: loc.name,
      unlocked: unlocked.includes(loc.id),
      completed: required.filter((s) => completed.includes(s.id)).length,
      total: required.length,
    };
  });

module.exports = {
  KNOCKOUT_RESTORE,
  MAX_TALK_STEPS,
  START_METERS,
  applyMeters,
  defaultWorldState,
  evaluateDecision,
  evaluateInvestigation,
  evaluateMiniGame,
  evaluateRecovery,
  scoreHunt,
  scoreMatch,
  isLocationComplete,
  locationProgress,
  meterDelta,
  normalizeWorldState,
  publicDefence,
  publicStaging,
  publicTalkNode,
  renderScenario,
  starsFor,
  stepTalk,
  unlockedLocations,
  xpAward,
  xpForStars,
};
