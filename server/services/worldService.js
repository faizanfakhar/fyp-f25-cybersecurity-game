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
  return { ref, encounter, scenario, rendered: rules.renderScenario(scenario, encounter.variantId) };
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
/** The location's open encounter, or a new one from the Director. */
const nextEncounter = async (uid, location, rng = Math.random) =>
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
        const rendered = rules.renderScenario(SCENARIO_BY_ID[open.scenarioId], open.variantId);
        return { encounter: armedPayload(openId, open, rendered) };
      }
    }

    const scenario = pickScenario(SCENARIOS, world, location, rng);
    if (!scenario) return { encounter: null };
    const variantId = pickVariant(scenario, world, rng);

    const ref = db.collection(ENCOUNTERS).doc();
    const now = Timestamp.now();
    const encounter = {
      uid,
      location,
      scenarioId: scenario.id,
      variantId,
      status: "armed",
      talk: scenario.defence.type === "T" ? { nodeId: scenario.defence.start, path: [] } : null,
      createdAt: now,
      startedAt: null,
      completedAt: null,
      result: null,
    };
    tx.set(ref, encounter);
    tx.update(userRef, { worldState: { ...world, open: { ...world.open, [location]: ref.id } } });
    return { encounter: armedPayload(ref.id, encounter, rules.renderScenario(scenario, variantId)) };
  });

// ── POST /api/encounters/:id/begin ───────────────────────────
/** Start the clock (once) and send the defence payload. Safe to repeat. */
const beginEncounter = async (uid, encounterId) =>
  db.runTransaction(async (tx) => {
    const { ref, encounter, rendered } = await readEncounter(tx, uid, encounterId);
    if (encounter.status === "done") throw httpError(409, "This encounter is already over.");

    if (encounter.status === "armed") {
      tx.update(ref, { status: "active", startedAt: Timestamp.now() });
    }
    const defence = rules.publicDefence(rendered);
    // A Talk resumed after a refresh continues where it stopped.
    if (defence.type === "T" && encounter.talk?.nodeId) {
      defence.node = rules.publicTalkNode(rendered.defence, encounter.talk.nodeId);
    }
    // …and a Decision that went wrong resumes in its recovery mini-game.
    if (encounter.recovery && rendered.defence.recovery) {
      const { gameId, prompt, params } = rendered.defence.recovery;
      defence.recovery = { gameId, prompt, params };
    }
    return {
      id: encounterId,
      status: "active",
      ...rules.publicStaging(rendered),
      story: rendered.story,
      cyberSense: true, // turned off by hard difficulty / New Game+ (Phase 7)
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
    debrief: { ...rendered.debrief, reveal: evaluation.reveal },
  };

  tx.update(ref, {
    status: "done",
    completedAt: now,
    talk: encounter.talk ?? null,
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
    const evaluation = evaluate(enc, now);
    if (evaluation.error) throw httpError(400, evaluation.error);
    if (evaluation.done === false) {
      tx.update(enc.ref, evaluation.patch);
      return { done: false, ...evaluation.reply };
    }
    if (evaluation.talk) enc.encounter.talk = evaluation.talk;
    return { done: true, result: finish(tx, owner, enc, evaluation, now) };
  });

// ── POST /api/encounters/:id/respond (D, T, I) ───────────────
const respond = (uid, encounterId, body) =>
  judge(uid, encounterId, ({ rendered, encounter }, now) => {
    const d = rendered.defence;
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
  judge(uid, encounterId, ({ rendered, encounter }, now) => {
    if (encounter.recovery && rendered.defence.recovery) {
      const since = now.toMillis() - (encounter.recovery.startedAt?.toMillis?.() ?? now.toMillis());
      return rules.evaluateRecovery(rendered.defence.recovery, body, since, encounter.recovery.reveal);
    }
    if (rendered.defence.type !== "M") return { error: "This encounter is not a mini-game." };
    const elapsed = now.toMillis() - (encounter.startedAt?.toMillis?.() ?? now.toMillis());
    return rules.evaluateMiniGame(rendered.defence, body, elapsed);
  }).then(wrapDone);

// A repeated final request gets the stored result back, in the same shape.
const wrapDone = (out) => (out.alreadyDone ? { done: true, result: out, alreadyDone: true } : out);

module.exports = { beginEncounter, getWorldState, nextEncounter, respond, submitMiniGame };
