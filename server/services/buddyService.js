// ============================================================
// services/buddyService.js — Cyber Buddy (phone chatbot) and the
// one-line debrief tip. The only live AI in play (CLAUDE.md rule 5).
//
// Cyber Buddy gets the question plus safe context worked out here
// (location, the nearby attack type, whether an attack is open), never
// an answer key. Common questions are cached, each player is
// rate-limited, and fixed tips cover any AI failure.
//
// Debrief tips are cached in Firestore per attack type + outcome + how
// often the player blocks that type, so most debriefs never call the AI.
// ============================================================

const { Timestamp } = require("firebase-admin/firestore");
const { z } = require("zod");
const { db } = require("./firebaseAdmin");
const aiClient = require("./aiClient");
const { SCENARIO_BY_ID } = require("../content/scenarios");
const { LOCATION_IDS } = require("../content/scenarioSchema");
const { fixedTip } = require("../content/tips");
const { successRate } = require("./director");

const httpError = (status, message) => Object.assign(new Error(message), { status });

// Words that would give a verdict away while an attack is open.
const ANSWER_LABELS = ["scam", "fake", "safe", "legit", "legitimate", "genuine", "phishing", "fraud"];

// ── Per-player rate limit (in memory, per server process) ────

const LIMITS = { perMinute: 8, perDay: 120 };
const usage = new Map(); // uid -> timestamps (ms)

const checkRate = (uid, now = Date.now()) => {
  const recent = (usage.get(uid) || []).filter((t) => now - t < 24 * 3600 * 1000);
  if (recent.filter((t) => now - t < 60 * 1000).length >= LIMITS.perMinute) {
    throw httpError(429, "Cyber Buddy needs a breather. Try again in a minute.");
  }
  if (recent.length >= LIMITS.perDay) {
    throw httpError(429, "That's enough questions for today. Cyber Buddy is back tomorrow.");
  }
  recent.push(now);
  usage.set(uid, recent);
};

// ── Answer cache for common first questions ──────────────────

const CACHE_MAX = 300;
const CACHE_MS = 6 * 3600 * 1000;
const answers = new Map(); // key -> { at, reply, model }

const normalise = (text) => text.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
const cacheKey = (message, attackType, open) => `${normalise(message)}|${attackType || ""}|${open ? 1 : 0}`;

const cacheGet = (key) => {
  const hit = answers.get(key);
  if (!hit || Date.now() - hit.at > CACHE_MS) return null;
  answers.delete(key); // refresh its place (LRU)
  answers.set(key, hit);
  return hit;
};

const cacheSet = (key, value) => {
  answers.set(key, { ...value, at: Date.now() });
  while (answers.size > CACHE_MAX) answers.delete(answers.keys().next().value);
};

// ── Context: worked out on the server, never sent by the client ──

/** The location's open encounter, as safe context: type and whether it is live. */
const contextFor = async (uid, location) => {
  if (!location) return { location: null, attackType: null, encounterOpen: false };
  const userSnap = await db.collection("users").doc(uid).get();
  const openId = userSnap.exists ? userSnap.data().worldState?.open?.[location] : null;
  if (!openId) return { location, attackType: null, encounterOpen: false };
  const encSnap = await db.collection("encounters").doc(openId).get();
  const encounter = encSnap.exists ? encSnap.data() : null;
  if (!encounter || encounter.uid !== uid || encounter.status === "done") {
    return { location, attackType: null, encounterOpen: false };
  }
  return {
    location,
    attackType: SCENARIO_BY_ID[encounter.scenarioId]?.attackType ?? null,
    // Armed counts as open: the player may be looking at the bait already.
    encounterOpen: true,
  };
};

const askSchema = z.object({
  message: z.string().trim().min(1).max(500),
  history: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().trim().min(1).max(1000) }))
    .max(10)
    .default([]),
  location: z.enum(LOCATION_IDS).optional(),
});

const log = (entry) =>
  db.collection("chatLogs").doc().set({ ...entry, timestamp: Timestamp.now() })
    .catch((error) => console.error("Chat log write failed:", error.message)); // never blocks the reply

const ask = async (uid, body) => {
  const input = askSchema.safeParse(body ?? {});
  if (!input.success) throw Object.assign(httpError(400, "Invalid question."), { details: input.error.issues });
  checkRate(uid);
  const { message, history, location } = input.data;
  const context = await contextFor(uid, location);

  const key = history.length === 0 ? cacheKey(message, context.attackType, context.encounterOpen) : null;
  const hit = key && cacheGet(key);
  let out;
  if (hit) {
    out = { reply: hit.reply, model: hit.model, fallback: false, filtered: false, cached: true };
  } else {
    try {
      const result = await aiClient.buddy({
        message,
        history,
        context: { ...context, answerLabels: context.encounterOpen ? ANSWER_LABELS : [] },
      });
      out = {
        reply: result.reply,
        model: result.model,
        fallback: Boolean(result.fallback),
        filtered: Boolean(result.filtered),
        cached: false,
      };
      if (key && !out.fallback && !out.filtered) cacheSet(key, { reply: out.reply, model: out.model });
    } catch {
      out = { reply: fixedTip(context.attackType), model: "fixed-tips", fallback: true, filtered: false, cached: false };
    }
  }

  await log({
    uid,
    userMessage: message,
    aiResponse: out.reply,
    model: out.model,
    fallback: out.fallback,
    filtered: out.filtered,
    cached: out.cached,
    context,
  });
  return { reply: out.reply, aiGenerated: !out.fallback, fallback: out.fallback, cached: out.cached };
};

// ── Debrief tip ──────────────────────────────────────────────

const band = (typeStats, attackType) => {
  if (!typeStats?.[attackType]?.attempts) return "unknown";
  const rate = successRate(typeStats, attackType);
  return rate < 0.5 ? "low" : rate < 0.8 ? "mid" : "high";
};

const debriefTip = async (uid, encounterId) => {
  const encSnap = await db.collection("encounters").doc(encounterId).get();
  if (!encSnap.exists) throw httpError(404, "Encounter not found.");
  const encounter = encSnap.data();
  if (encounter.uid !== uid) throw httpError(403, "This encounter belongs to another player.");
  // Only after the verdict: a tip during an attack could hint at the answer.
  if (encounter.status !== "done") throw httpError(409, "The tip comes with the debrief.");
  const scenario = SCENARIO_BY_ID[encounter.scenarioId];
  if (!scenario) throw httpError(410, "This scenario no longer exists.");

  const userSnap = await db.collection("users").doc(uid).get();
  const typeStats = userSnap.exists ? userSnap.data().worldState?.typeStats : null;
  const outcome = encounter.result?.outcome === "blocked" ? "blocked" : "breach";
  const successBand = band(typeStats, scenario.attackType);
  const id = `${scenario.attackType}__${outcome}__${successBand}`;

  const ref = db.collection("tipCache").doc(id);
  const cached = await ref.get();
  if (cached.exists && cached.data().tip) {
    return { tip: cached.data().tip, source: "cache", aiGenerated: true };
  }
  try {
    const result = await aiClient.tip({
      attackType: scenario.attackType,
      outcome,
      successBand,
      lesson: (scenario.debrief?.lesson || "").slice(0, 400),
    });
    if (!result.fallback && result.tip) {
      await ref.set({
        tip: result.tip,
        attackType: scenario.attackType,
        outcome,
        successBand,
        provider: result.provider,
        model: result.model,
        promptVersion: result.promptVersion,
        createdAt: Timestamp.now(),
      });
      return { tip: result.tip, source: "ai", aiGenerated: true };
    }
  } catch {
    // fall through to the stored tip
  }
  return { tip: fixedTip(scenario.attackType), source: "stored", aiGenerated: false };
};

const resetForTests = () => {
  usage.clear();
  answers.clear();
};

module.exports = { ANSWER_LABELS, LIMITS, ask, cacheKey, checkRate, contextFor, debriefTip, resetForTests };
