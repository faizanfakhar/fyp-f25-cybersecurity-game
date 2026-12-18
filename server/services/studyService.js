// ============================================================
// services/studyService.js — the pre-test / post-test awareness
// study (Phase 10).
//
//   consent  → pre-test (before the first attack) → play →
//   post-test (≥ 30 min after the pre-test and ≥ 3 attacks since)
//
// One document per participant in studyResults/{uid}, written by
// the Admin SDK only (Firestore rules deny clients). Scoring is on
// the server; the correct answers are only revealed after the
// post-test, when no further test can be taken.
//
// Admin views use buildSummary() and buildCsv(): aggregates and
// anonymised rows (P001…, dates without times), never uids,
// names or e-mails.
// ============================================================

const crypto = require("node:crypto");
const { Timestamp } = require("firebase-admin/firestore");
const { db } = require("./firebaseAdmin");
const { QUIZ_VERSION, QUESTIONS, QUESTION_BY_ID } = require("../content/studyQuiz");
const { normalizeWorldState } = require("./encounterRules");
const { describe, mean, pairedTTest, round } = require("./stats");

const PHASES = ["pre", "post"];
const TOTAL = QUESTIONS.length;
const CONSENT_VERSION = "2026-12";

const intFromEnv = (name, fallback) => {
  const v = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(v) && v >= 0 ? v : fallback;
};
// Overridable for the end-to-end tests; the study itself uses the defaults.
const postRules = () => ({
  minMinutes: intFromEnv("STUDY_POST_MIN_MINUTES", 30),
  minAttacks: intFromEnv("STUDY_POST_MIN_ATTACKS", 3),
});

const httpError = (status, message) => Object.assign(new Error(message), { status, expose: true });
const toMillis = (ts) => (ts?.toMillis ? ts.toMillis() : typeof ts === "number" ? ts : ts ? Date.parse(ts) : null);
const iso = (ts) => (toMillis(ts) === null ? null : new Date(toMillis(ts)).toISOString());

/** Attacks the player has finished (every outcome), from the world state. */
const attacksFinished = (world) => Object.values(world.played || {}).reduce((a, n) => a + (Number(n) || 0), 0);

// ── Seeded shuffles: the order is random per player and phase, but
// stable across reloads of the same test. ─────────────────────

const seedFrom = (text) => crypto.createHash("sha256").update(text).digest().readUInt32LE(0);
const mulberry32 = (seed) => () => {
  let t = (seed += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const shuffle = (items, rand) => {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/** The questions for one player and phase, shuffled, without answers. */
const quizFor = (uid, phase) => {
  const rand = mulberry32(seedFrom(`${uid}|${phase}|${QUIZ_VERSION}`));
  return shuffle(QUESTIONS, rand).map((q) => ({
    id: q.id,
    prompt: q.prompt,
    options: shuffle(q.options, rand).map((o) => ({ id: o.id, text: o.text })),
  }));
};

/** Score an answer map { questionId: optionId } against the key. */
const scoreAnswers = (answers) => {
  const unknown = Object.keys(answers).filter((id) => !QUESTION_BY_ID[id]);
  if (unknown.length) throw httpError(400, `Unknown question: ${unknown[0]}.`);
  const detail = {};
  let score = 0;
  for (const q of QUESTIONS) {
    const optionId = answers[q.id] ?? null;
    if (optionId !== null && !q.options.some((o) => o.id === optionId)) throw httpError(400, `Unknown option for ${q.id}.`);
    const correct = optionId === q.correct;
    if (correct) score += 1;
    detail[q.id] = { optionId, correct };
  }
  return { score, total: TOTAL, answers: detail };
};

// ── Status ───────────────────────────────────────────────────

/**
 * What the player should see next. Pure: takes the stored study
 * document (or null) and the world state.
 */
const statusOf = (doc, world, nowMs = Date.now()) => {
  const rules = postRules();
  const fresh = attacksFinished(world) === 0;
  const offered = Boolean(doc) || fresh;
  const consent = doc?.withdrawn ? "withdrawn" : doc?.consent ? (doc.consent.agreed ? "agreed" : "declined") : null;
  const pre = doc?.pre ? { score: doc.pre.score, total: doc.pre.total, at: iso(doc.pre.at) } : null;
  const post = doc?.post ? { score: doc.post.score, total: doc.post.total, at: iso(doc.post.at) } : null;

  let postStatus = null;
  if (pre && !post) {
    const preMs = toMillis(doc.pre.at);
    const availableAtMs = preMs + rules.minMinutes * 60_000;
    const attacksSincePre = Math.max(0, attacksFinished(world) - (doc.worldAtPre?.attacks ?? 0));
    postStatus = {
      ready: nowMs >= availableAtMs && attacksSincePre >= rules.minAttacks,
      availableAt: new Date(availableAtMs).toISOString(),
      minutesLeft: Math.max(0, Math.ceil((availableAtMs - nowMs) / 60_000)),
      attacksSincePre,
      attacksNeeded: rules.minAttacks,
    };
  }

  let next = "none";
  if (offered && consent === null) next = "consent";
  else if (consent === "agreed" && !pre) next = "pre";
  else if (consent === "agreed" && pre && !post) next = postStatus.ready ? "post" : "play";
  else if (consent === "agreed" && post) next = "done";

  return { version: QUIZ_VERSION, total: TOTAL, offered, consent, pre, post, postStatus, next };
};

const readBoth = async (uid) => {
  const [studySnap, userSnap] = await Promise.all([db.collection("studyResults").doc(uid).get(), db.collection("users").doc(uid).get()]);
  if (!userSnap.exists) throw httpError(404, "User not found.");
  return { doc: studySnap.exists ? studySnap.data() : null, world: normalizeWorldState(userSnap.data().worldState) };
};

const getStatus = async (uid, { now = Date.now() } = {}) => {
  const { doc, world } = await readBoth(uid);
  return statusOf(doc, world, now);
};

// ── Consent ──────────────────────────────────────────────────

const giveConsent = async (uid, agreed, { now = Date.now() } = {}) => {
  const ref = db.collection("studyResults").doc(uid);
  const userRef = db.collection("users").doc(uid);
  await db.runTransaction(async (tx) => {
    const [snap, userSnap] = await Promise.all([tx.get(ref), tx.get(userRef)]);
    if (!userSnap.exists) throw httpError(404, "User not found.");
    const status = statusOf(snap.exists ? snap.data() : null, normalizeWorldState(userSnap.data().worldState), now);
    if (!status.offered) throw httpError(409, "The study is only for players who have not played yet.");
    if (status.consent !== null) throw httpError(409, "Consent was already recorded.");
    tx.set(ref, { uid, consent: { agreed: Boolean(agreed), at: Timestamp.fromMillis(now), version: CONSENT_VERSION }, withdrawn: false });
  });
  return getStatus(uid, { now });
};

/** Withdraw: the player's answers are kept out of every export and summary. */
const withdraw = async (uid, { now = Date.now() } = {}) => {
  const ref = db.collection("studyResults").doc(uid);
  const snap = await ref.get();
  if (!snap.exists || !snap.data().consent?.agreed) throw httpError(409, "There is no study participation to withdraw.");
  await ref.update({ withdrawn: true, withdrawnAt: Timestamp.fromMillis(now) });
  return getStatus(uid, { now });
};

// ── Quiz ─────────────────────────────────────────────────────

const checkPhaseOpen = (status, phase) => {
  if (status.consent !== "agreed") throw httpError(403, "The quiz is only for study participants.");
  if (phase === "pre" && status.pre) throw httpError(409, "The pre-test was already taken.");
  if (phase === "post") {
    if (!status.pre) throw httpError(409, "Take the pre-test first.");
    if (status.post) throw httpError(409, "The post-test was already taken.");
    if (!status.postStatus.ready) throw httpError(409, "The post-test opens after a 30-minute session.");
  }
};

const getQuiz = async (uid, phase, { now = Date.now() } = {}) => {
  if (!PHASES.includes(phase)) throw httpError(400, "Unknown phase.");
  checkPhaseOpen(await getStatus(uid, { now }), phase);
  return { phase, version: QUIZ_VERSION, total: TOTAL, questions: quizFor(uid, phase) };
};

const submitQuiz = async (uid, phase, { answers, durationMs }, { now = Date.now() } = {}) => {
  if (!PHASES.includes(phase)) throw httpError(400, "Unknown phase.");
  const scored = scoreAnswers(answers);
  const ref = db.collection("studyResults").doc(uid);
  const userRef = db.collection("users").doc(uid);

  const saved = await db.runTransaction(async (tx) => {
    const [snap, userSnap] = await Promise.all([tx.get(ref), tx.get(userRef)]);
    if (!userSnap.exists) throw httpError(404, "User not found.");
    const doc = snap.exists ? snap.data() : null;
    const world = normalizeWorldState(userSnap.data().worldState);
    const status = statusOf(doc, world, now);
    checkPhaseOpen(status, phase);
    const entry = {
      ...scored,
      at: Timestamp.fromMillis(now),
      durationMs: Math.max(0, Math.round(durationMs || 0)),
      version: QUIZ_VERSION,
      order: quizFor(uid, phase).map((q) => q.id),
    };
    const fields = { [phase]: entry };
    if (phase === "pre") fields.worldAtPre = { attacks: attacksFinished(world), playMs: world.playMs || 0 };
    if (phase === "post") fields.worldAtPost = { attacks: attacksFinished(world), playMs: world.playMs || 0 };
    tx.update(ref, fields);
    return { doc, entry };
  });

  const out = { phase, score: saved.entry.score, total: TOTAL };
  if (phase === "post") {
    out.preScore = saved.doc.pre.score;
    // Nothing left to protect: show what was right, with the reason.
    out.review = QUESTIONS.map((q) => ({
      id: q.id,
      prompt: q.prompt,
      yourOptionId: scored.answers[q.id].optionId,
      correct: scored.answers[q.id].correct,
      answer: q.options.find((o) => o.id === q.correct).text,
      explanation: q.explanation,
    }));
  }
  return out;
};

// ── Admin: summary and anonymised export ─────────────────────

/** Participants who agreed and did not withdraw, oldest pre-test first. */
const participants = (docs) =>
  docs
    .filter((d) => d.consent?.agreed && !d.withdrawn && d.pre)
    .sort((a, b) => toMillis(a.pre.at) - toMillis(b.pre.at));

const pctOf = (score) => round((score / TOTAL) * 100, 1);

/** Aggregates for the Evaluation chapter. Scores are out of 15. */
const buildSummary = (docs) => {
  const consented = docs.filter((d) => d.consent?.agreed && !d.withdrawn);
  const people = participants(docs);
  const paired = people.filter((d) => d.post);
  const pre = paired.map((d) => d.pre.score);
  const post = paired.map((d) => d.post.score);
  const gains = paired.map((d) => d.post.score - d.pre.score);
  const test = pairedTTest(pre, post);

  const perQuestion = QUESTIONS.map((q) => {
    const rate = (phase) => (paired.length ? round(paired.filter((d) => d[phase].answers?.[q.id]?.correct).length / paired.length, 3) : null);
    return { id: q.id, topic: q.topic, preRate: rate("pre"), postRate: rate("post") };
  });

  const minutesBetween = paired.map((d) => (toMillis(d.post.at) - toMillis(d.pre.at)) / 60_000);

  return {
    version: QUIZ_VERSION,
    maxScore: TOTAL,
    counts: {
      offered: docs.length,
      agreed: consented.length,
      declined: docs.filter((d) => d.consent && !d.consent.agreed).length,
      withdrawn: docs.filter((d) => d.withdrawn).length,
      preTaken: people.length,
      paired: paired.length,
    },
    pre: describe(pre),
    post: describe(post),
    improvement: describe(gains),
    prePct: pre.length ? pctOf(mean(pre)) : null,
    postPct: post.length ? pctOf(mean(post)) : null,
    tTest: test,
    medianMinutesBetween: describe(minutesBetween).median,
    perQuestion,
  };
};

const csvCell = (v) => {
  if (v === null || v === undefined) return "";
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const day = (ts) => (toMillis(ts) === null ? null : new Date(toMillis(ts)).toISOString().slice(0, 10));

/** Anonymised CSV: one row per participant, no uid, name, e-mail or time of day. */
const buildCsv = (docs) => {
  const qCols = QUESTIONS.flatMap((q) => [`${q.id}_pre`, `${q.id}_post`]);
  const header = [
    "participant",
    "pre_score",
    "post_score",
    "max_score",
    "improvement",
    "pre_date",
    "post_date",
    "minutes_between",
    "attacks_between",
    "pre_seconds",
    "post_seconds",
    ...qCols,
  ];
  const rows = participants(docs).map((d, i) => {
    const post = d.post || null;
    const bit = (entry, id) => (entry ? (entry.answers?.[id]?.correct ? 1 : 0) : null);
    return [
      `P${String(i + 1).padStart(3, "0")}`,
      d.pre.score,
      post?.score ?? null,
      TOTAL,
      post ? post.score - d.pre.score : null,
      day(d.pre.at),
      post ? day(post.at) : null,
      post ? Math.round((toMillis(post.at) - toMillis(d.pre.at)) / 60_000) : null,
      post && d.worldAtPost && d.worldAtPre ? d.worldAtPost.attacks - d.worldAtPre.attacks : null,
      Math.round((d.pre.durationMs || 0) / 1000),
      post ? Math.round((post.durationMs || 0) / 1000) : null,
      ...QUESTIONS.flatMap((q) => [bit(d.pre, q.id), bit(post, q.id)]),
    ];
  });
  return [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\n") + "\n";
};

const readAll = async () => {
  const snap = await db.collection("studyResults").get();
  return snap.docs.map((d) => d.data());
};

module.exports = {
  PHASES,
  CONSENT_VERSION,
  quizFor,
  scoreAnswers,
  statusOf,
  getStatus,
  giveConsent,
  withdraw,
  getQuiz,
  submitQuiz,
  buildSummary,
  buildCsv,
  readAll,
  attacksFinished,
};
