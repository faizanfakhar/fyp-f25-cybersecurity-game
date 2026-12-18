// ============================================================
// services/worldService.js — CyberCity world state and encounters.
//
//   encounter: armed → active → done
//     armed   the Director picked a scenario + variant for a location;
//             the client knows only how it starts (staging)
//     active  the player triggered it; the server started the clock
//             and sent the defence UI its payload (no answers)
//     done    the server judged the response, applied consequences
//             and returned the debrief (now with the answer key)
//
// users/{uid}.worldState is written here only (Admin SDK); the
// client never writes meters, stars, unlocks, flags or upgrades.
// Encounters live in encounters/{id}, which clients cannot read.
// ============================================================

const { Timestamp } = require("firebase-admin/firestore");
const { db } = require("./firebaseAdmin");
const { SCENARIOS, SCENARIO_BY_ID } = require("../content/scenarios");
const { calculateLevel } = require("./scoring");
const { pickScenario, pickVariant } = require("./director");
const rules = require("./encounterRules");
const finalEvent = require("./finalEvent");
const gameEnd = require("./gameEnd");
const variantPool = require("./variantPool");

const lookup = (id) => SCENARIO_BY_ID[id];

/**
 * Render an encounter's scenario. An approved AI variant is stored on the
 * encounter when it is armed, so later approval changes or edits never
 * alter an attack already in progress.
 */
const renderEncounter = (scenario, encounter) =>
  rules.renderScenario(
    encounter.poolVariant ? { ...scenario, variants: [...scenario.variants, encounter.poolVariant] } : scenario,
    encounter.variantId
  );

/** New Game+ plays every mini-game on Hard (MiniGameScene offers only params.level). */
const hardParams = (defence, world) => {
  if (!world.hard) return defence;
  if (defence.type === "M") return { ...defence, params: { ...defence.params, level: 3 } };
  if (defence.recovery) return { ...defence, recovery: { ...defence.recovery, params: { ...defence.recovery.params, level: 3 } } };
  return defence;
};
const hardStep = (step, world) => (step ? { ...step, defence: hardParams(step.defence, world) } : step);

const ENCOUNTERS = "encounters";

const httpError = (status, message, details) => {
  const error = new Error(message);
  error.status = status;
  if (details) error.details = details;
  return error;
};

const readUser = async (tx, uid) => {
  const ref = db.collection("users").doc(uid);
  const snap = await tx.get(ref);
  if (!snap.exists) throw httpError(404, "User profile not found.");
  const user = snap.data();
  const world = rules.normalizeWorldState(user.worldState);
  world.unlockedLocations = rules.unlockedLocations(SCENARIOS, world.completed);
  return { ref, user, world };
};

const readEncounter = async (tx, uid, encounterId) => {
  const ref = db.collection(ENCOUNTERS).doc(encounterId);
  const snap = await tx.get(ref);
  if (!snap.exists) throw httpError(404, "Encounter not found.");
  const encounter = snap.data();
  if (encounter.uid !== uid) throw httpError(403, "This encounter belongs to another player.");
  const scenario = SCENARIO_BY_ID[encounter.scenarioId];
  if (!scenario) throw httpError(410, "This scenario no longer exists.");
  return { ref, encounter, scenario, rendered: renderEncounter(scenario, encounter) };
};

/** The player's view of their world state. */
const publicWorld = (world, user) => ({
  unlockedLocations: world.unlockedLocations,
  meters: world.meters,
  upgrades: world.upgrades,
  flags: world.flags,
  stars: world.stars,
  xp: world.xp,
  totalScore: user.totalScore || 0,
  level: user.level || 1,
  locations: rules.locationProgress(SCENARIOS, world.completed, world.unlockedLocations),
  gameComplete: Boolean(world.gameComplete),
  ngPlus: world.ngPlus || 0,
  hard: Boolean(world.hard),
});

const armedPayload = (id, encounter, rendered) => ({
  id,
  status: encounter.status,
  ...rules.publicStaging(rendered),
});

// ── GET /api/world/state ─────────────────────────────────────
const getWorldState = async (uid) =>
  db.runTransaction(async (tx) => {
    const { user, world } = await readUser(tx, uid);
    return publicWorld(world, user);
  });

// ── POST /api/director/next ──────────────────────────────────
/**
 * The location's open encounter, or a new one from the Director.
 * @param {{ platform?: "web"|"mobile", rng?: () => number }} [opts]
 */
const nextEncounter = async (uid, location, { platform = "web", rng = Math.random } = {}) =>
  db.runTransaction(async (tx) => {
    const { ref: userRef, world } = await readUser(tx, uid);
    if (!world.unlockedLocations.includes(location)) {
      throw httpError(403, "That location is still locked.");
    }

    const openId = world.open[location];
    if (openId) {
      const snap = await tx.get(db.collection(ENCOUNTERS).doc(openId));
      const open = snap.exists ? snap.data() : null;
      if (open && open.status !== "done" && SCENARIO_BY_ID[open.scenarioId]) {
        const rendered = renderEncounter(SCENARIO_BY_ID[open.scenarioId], open);
        return { encounter: armedPayload(openId, open, rendered) };
      }
    }

    const scenario = pickScenario(SCENARIOS, world, location, rng);
    if (!scenario) return { encounter: null };
    // Content-file variants plus any admin-approved AI variants.
    const pool = scenario.defence.type === "F" ? [] : await variantPool.approvedVariants(scenario.id);
    const variantId = pickVariant({ ...scenario, variants: [...scenario.variants, ...pool] }, world, rng);
    const poolVariant = pool.find((v) => v.id === variantId);

    const ref = db.collection(ENCOUNTERS).doc();
    const now = Timestamp.now();
    const encounter = {
      uid,
      location,
      scenarioId: scenario.id,
      variantId,
      ...(poolVariant ? { poolVariant: { id: poolVariant.id, vars: poolVariant.vars } } : {}),
      status: "armed",
      platform: platform === "mobile" ? "mobile" : "web",
      talk: scenario.defence.type === "T" ? { nodeId: scenario.defence.start, path: [] } : null,
      final: scenario.defence.type === "F" ? finalEvent.emptyFinal() : null,
      createdAt: now,
      startedAt: null,
      completedAt: null,
      result: null,
    };
    tx.set(ref, encounter);
    tx.update(userRef, { worldState: { ...world, open: { ...world.open, [location]: ref.id } } });
    return { encounter: armedPayload(ref.id, encounter, renderEncounter(scenario, encounter)) };
  });

// ── POST /api/encounters/:id/begin ───────────────────────────
/** Start the clock (once) and send the defence payload. Safe to repeat. */
const beginEncounter = async (uid, encounterId) =>
  db.runTransaction(async (tx) => {
    const { ref, encounter, rendered } = await readEncounter(tx, uid, encounterId);
    const { world } = await readUser(tx, uid);
    if (encounter.status === "done") throw httpError(409, "This encounter is already over.");

    const now = Timestamp.now();
    if (encounter.status === "armed") {
      tx.update(ref, { status: "active", startedAt: now });
    }
    if (rendered.defence.type === "F") {
      // The final event: alerts first; after a refresh, the alert in progress.
      const defence = finalEvent.publicFinal(rendered.defence);
      const final = encounter.final ?? finalEvent.emptyFinal();
      const started = encounter.startedAt?.toMillis?.() ?? now.toMillis();
      defence.secondsLeft = Math.max(0, Math.round(rendered.defence.timerSec - (now.toMillis() - started) / 1000));
      if (final.order && final.index < final.order.length) {
        defence.current = hardStep(finalEvent.publicStep(rendered.defence, final.order[final.index], lookup, final.talk), world);
      }
      return {
        id: encounterId,
        status: "active",
        ...rules.publicStaging(rendered),
        story: rendered.story,
        cyberSense: !world.hard,
        parTimeSec: rendered.parTimeSec,
        defence,
      };
    }
    const defence = hardParams(rules.publicDefence(rendered), world);
    // A Talk resumed after a refresh continues where it stopped.
    if (defence.type === "T" && encounter.talk?.nodeId) {
      defence.node = rules.publicTalkNode(rendered.defence, encounter.talk.nodeId);
    }
    // …and a Decision that went wrong resumes in its recovery mini-game.
    if (encounter.recovery && rendered.defence.recovery) {
      const { gameId, prompt, params } = rendered.defence.recovery;
      defence.recovery = { gameId, prompt, params: world.hard ? { ...params, level: 3 } : params };
    }
    return {
      id: encounterId,
      status: "active",
      ...rules.publicStaging(rendered),
      story: rendered.story,
      cyberSense: !world.hard, // off in New Game+
      parTimeSec: rendered.parTimeSec,
      defence,
    };
  });

// ── Judging ──────────────────────────────────────────────────

/** Apply a final evaluation: consequences, stars, XP, unlocks, debrief. */
const finish = (tx, { ref: userRef, user, world }, { ref, encounter, scenario, rendered }, evaluation, now) => {
  const durationMs = Math.max(0, now.toMillis() - (encounter.startedAt?.toMillis?.() ?? now.toMillis()));
  const { blocked, accuracy } = evaluation;
  const stars = rules.starsFor({ blocked, accuracy, durationMs, parTimeSec: scenario.parTimeSec });
  const previousStars = world.stars[scenario.id] || 0;
  const xp = blocked ? rules.xpAward(scenario.consequences.success.xp, previousStars, stars) : 0;

  const { delta, upgradeNotes } = rules.meterDelta(scenario.consequences, blocked, world.upgrades, evaluation.damageScale ?? 1);
  if (evaluation.recovered) upgradeNotes.unshift("You contained the attack, so the damage was reduced.");
  const { meters, knockedOut } = rules.applyMeters(world.meters, delta);
  const flagsAdded = blocked || evaluation.recovered ? [] : scenario.consequences.failure.flags.filter((f) => !world.flags.includes(f));

  const completed = blocked && !world.completed.includes(scenario.id) ? [...world.completed, scenario.id] : world.completed;
  // Blocking the final coordinated attack (#28) finishes the story.
  const endsGame = blocked && scenario.defence.type === "F";
  const unlocked = rules.unlockedLocations(SCENARIOS, completed);
  const newlyUnlocked = unlocked.filter((id) => !world.unlockedLocations.includes(id));

  const stats = world.typeStats[scenario.attackType] || { attempts: 0, blocked: 0 };
  const replay = { ...world.replay };
  if (knockedOut) replay[encounter.location] = scenario.id;
  else if (replay[encounter.location] === scenario.id) delete replay[encounter.location];
  const open = { ...world.open };
  delete open[encounter.location];

  const nextWorld = {
    ...world,
    unlockedLocations: unlocked,
    meters,
    flags: [...world.flags, ...flagsAdded],
    stars: { ...world.stars, [scenario.id]: Math.max(previousStars, stars) },
    completed,
    played: { ...world.played, [scenario.id]: (world.played[scenario.id] || 0) + 1 },
    typeStats: {
      ...world.typeStats,
      [scenario.attackType]: { attempts: stats.attempts + 1, blocked: stats.blocked + (blocked ? 1 : 0) },
    },
    lastScenarioId: scenario.id,
    playMs: (world.playMs || 0) + durationMs,
    gameComplete: Boolean(world.gameComplete) || endsGame,
    finishedAt: world.finishedAt ?? (endsGame ? now : null),
    lastVariant: { ...world.lastVariant, [scenario.id]: encounter.variantId },
    replay,
    open,
    xp: world.xp + xp,
  };
  const totalScore = (user.totalScore || 0) + xp;
  const level = calculateLevel(totalScore);

  const result = {
    encounterId: ref.id,
    scenarioId: scenario.id,
    title: rendered.title,
    outcome: blocked ? "blocked" : evaluation.recovered ? "contained" : "breach",
    stars,
    previousStars,
    accuracy: Math.round(accuracy * 100) / 100,
    durationMs,
    parTimeSec: scenario.parTimeSec,
    xp,
    totalScore,
    level,
    leveledUp: level > (user.level || 1),
    meters,
    meterDelta: delta,
    knockedOut,
    flagsAdded,
    upgradeNotes,
    newlyUnlocked,
    gameComplete: endsGame,
    debrief: { ...rendered.debrief, reveal: evaluation.reveal },
  };

  tx.update(ref, {
    status: "done",
    completedAt: now,
    talk: encounter.talk ?? null,
    final: evaluation.final ?? encounter.final ?? null,
    result,
  });
  tx.update(userRef, { worldState: nextWorld, totalScore, level, lastActiveAt: now });
  return result;
};

/** Shared preamble for respond / minigame: both documents, active only. */
const judge = (uid, encounterId, evaluate) =>
  db.runTransaction(async (tx) => {
    const enc = await readEncounter(tx, uid, encounterId);
    const owner = await readUser(tx, uid);
    if (enc.encounter.status === "done") return { ...enc.encounter.result, alreadyDone: true };
    if (enc.encounter.status !== "active") throw httpError(409, "Begin the encounter first.");

    const now = Timestamp.now();
    const evaluation = evaluate(enc, now, owner.world);
    if (evaluation.error) throw httpError(400, evaluation.error);
    if (evaluation.done === false) {
      tx.update(enc.ref, evaluation.patch);
      return { done: false, ...evaluation.reply };
    }
    if (evaluation.talk) enc.encounter.talk = evaluation.talk;
    return { done: true, result: finish(tx, owner, enc, evaluation, now) };
  });

// ── Final event (F) ──────────────────────────────────────────
const startedMs = (encounter, now) => encounter.startedAt?.toMillis?.() ?? now.toMillis();

/** Turn a step outcome into judge()'s shape: continue, or the verdict. */
const finalOutcome = (d, out, world) => {
  if (out.error) return out;
  if (out.finished) return { ...finalEvent.evaluateFinal(d, out.final), final: out.final };
  const reply = out.node ? { node: out.node } : { step: hardStep(out.step, world) };
  return { done: false, patch: { final: out.final }, reply };
};

/** Late, or the client's timer ran out: what was not handled is a breach. */
const finalLate = (d, final) => ({ ...finalEvent.evaluateFinal(d, final, { late: true }), final });

const respondFinal = (d, encounter, body, now, world) => {
  const final = encounter.final ?? finalEvent.emptyFinal();
  const nowMs = now.toMillis();
  const started = startedMs(encounter, now);
  if (finalEvent.timedOut(d, started, nowMs)) return finalLate(d, final);
  if (body.timeout) {
    // Only believed once the timer has (nearly) run out on the server too.
    if (nowMs - started < d.timerSec * 1000 - 3000) return { error: "There is still time on the clock." };
    return finalLate(d, final);
  }
  if (!final.order) {
    const out = finalEvent.chooseOrder(d, final, body.order, lookup, nowMs);
    if (out.error) return out;
    return { done: false, patch: { final: out.final }, reply: { step: hardStep(out.step, world) } };
  }
  return finalOutcome(d, finalEvent.respondStep(d, final, body, lookup, nowMs), world);
};

const finalMiniGame = (d, encounter, body, now, world) => {
  const final = encounter.final ?? finalEvent.emptyFinal();
  const nowMs = now.toMillis();
  if (finalEvent.timedOut(d, startedMs(encounter, now), nowMs)) return finalLate(d, final);
  return finalOutcome(d, finalEvent.miniGameStep(d, final, body, lookup, nowMs), world);
};

// ── POST /api/encounters/:id/respond (D, T, I) ───────────────
const respond = (uid, encounterId, body) =>
  judge(uid, encounterId, ({ rendered, encounter }, now, world) => {
    const d = rendered.defence;
    if (d.type === "F") return respondFinal(d, encounter, body, now, world);
    if (encounter.recovery) return { error: "Finish the recovery mini-game first." };
    if (d.type === "D") {
      const evaluation = rules.evaluateDecision(d, body);
      // An unsafe answer with a recovery stage: continue with the mini-game.
      if (!evaluation.error && !evaluation.blocked && d.recovery) {
        const { gameId, prompt, params } = d.recovery;
        return {
          done: false,
          patch: { recovery: { reveal: evaluation.reveal, startedAt: now } },
          reply: { recovery: { gameId, prompt, params }, picked: evaluation.reveal.picked },
        };
      }
      return evaluation;
    }
    if (d.type === "I") return rules.evaluateInvestigation(d, body);
    if (d.type === "T") {
      const step = rules.stepTalk(d, encounter.talk, body);
      return step.done === false ? { done: false, patch: { talk: step.talk }, reply: { node: step.node } } : step;
    }
    return { error: "This encounter is a mini-game: send its result instead." };
  }).then(wrapDone);

// ── POST /api/encounters/:id/minigame (M) ────────────────────
const submitMiniGame = (uid, encounterId, body) =>
  judge(uid, encounterId, ({ rendered, encounter }, now, world) => {
    if (encounter.recovery && rendered.defence.recovery) {
      const since = now.toMillis() - (encounter.recovery.startedAt?.toMillis?.() ?? now.toMillis());
      return rules.evaluateRecovery(rendered.defence.recovery, body, since, encounter.recovery.reveal);
    }
    if (rendered.defence.type === "F") return finalMiniGame(rendered.defence, encounter, body, now, world);
    if (rendered.defence.type !== "M") return { error: "This encounter is not a mini-game." };
    const elapsed = now.toMillis() - (encounter.startedAt?.toMillis?.() ?? now.toMillis());
    return rules.evaluateMiniGame(rendered.defence, body, elapsed);
  }).then(wrapDone);

// A repeated final request gets the stored result back, in the same shape.
const wrapDone = (out) => (out.alreadyDone ? { done: true, result: out, alreadyDone: true } : out);

// ── GET /api/world/results ──────────────────────────────────
const getResults = async (uid) =>
  db.runTransaction(async (tx) => {
    const { world } = await readUser(tx, uid);
    return gameEnd.gameResults(world, SCENARIOS);
  });

// ── POST /api/world/new-game-plus ───────────────────────────
const startNewGamePlus = async (uid) =>
  db.runTransaction(async (tx) => {
    const { ref, user, world } = await readUser(tx, uid);
    const out = gameEnd.newGamePlus(world);
    if (out.error) throw httpError(409, out.error);
    tx.update(ref, { worldState: out.world, lastActiveAt: Timestamp.now() });
    return publicWorld(out.world, user);
  });

module.exports = { beginEncounter, getResults, getWorldState, nextEncounter, respond, startNewGamePlus, submitMiniGame };
