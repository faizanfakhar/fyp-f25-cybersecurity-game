const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { db, store } = require("./helpers/fakeFirestore");

require.cache[path.resolve(__dirname, "../services/firebaseAdmin.js")] = { exports: { db } };
const stats = require("../services/stats");
const study = require("../services/studyService");
const { settingsSchema, saveSettings, getSettings } = require("../services/settingsService");
const { QUESTIONS } = require("../content/studyQuiz");

const UID = "p1";
const T0 = Date.parse("2026-12-01T09:00:00Z");
const MIN = 60_000;
const allCorrect = () => Object.fromEntries(QUESTIONS.map((q) => [q.id, q.correct]));
const firstN = (n) => Object.fromEntries(QUESTIONS.map((q, i) => [q.id, i < n ? q.correct : q.options.find((o) => o.id !== q.correct).id]));
const setPlayed = (played) => store.set(`users/${UID}`, { ...store.get(`users/${UID}`), worldState: { played } });

test.beforeEach(() => {
  store.clear();
  store.set(`users/${UID}`, { worldState: {} });
});

// ── Statistics ───────────────────────────────────────────────

test("descriptive statistics", () => {
  assert.equal(stats.mean([1, 2, 3, 4]), 2.5);
  assert.equal(stats.median([5, 1, 3]), 3);
  assert.equal(stats.median([4, 1, 3, 2]), 2.5);
  assert.equal(Math.round(stats.sd([2, 4, 4, 4, 5, 5, 7, 9]) * 1000) / 1000, 2.138);
  assert.equal(stats.sd([3]), null);
  assert.equal(stats.mean([]), null);
});

test("two-tailed t p-values match t tables", () => {
  // Critical values: p = 0.05 at t = 2.228 (df 10) and 2.042 (df 30); p = 0.01 at 3.169 (df 10).
  assert.ok(Math.abs(stats.tTwoTailedP(2.228, 10) - 0.05) < 0.0005);
  assert.ok(Math.abs(stats.tTwoTailedP(2.042, 30) - 0.05) < 0.0005);
  assert.ok(Math.abs(stats.tTwoTailedP(3.169, 10) - 0.01) < 0.0002);
  assert.ok(Math.abs(stats.tTwoTailedP(-2.0, 10) - 0.0734) < 0.0005);
  assert.equal(stats.tTwoTailedP(0, 5), 1);
});

test("paired t-test on a worked example", () => {
  // Differences 2, 3, 1, 4, 0, 2 → mean 2, sd 1.414, t = 3.464, df 5, p ≈ 0.018.
  const pre = [8, 7, 9, 6, 10, 8];
  const post = [10, 10, 10, 10, 10, 10];
  const r = stats.pairedTTest(pre, post);
  assert.equal(r.n, 6);
  assert.equal(r.meanDiff, 2);
  assert.equal(r.df, 5);
  assert.equal(r.t, 3.464);
  assert.ok(Math.abs(r.p - 0.018) < 0.001);
  assert.equal(r.cohenDz, 1.414);
  assert.equal(r.significant, true);
  assert.equal(stats.pairedTTest([1], [2]), null);
  assert.equal(stats.pairedTTest([1, 2], [3, 4]).t, null); // no variance in the differences
  assert.throws(() => stats.pairedTTest([1, 2], [1]));
});

// ── Quiz delivery and scoring ────────────────────────────────

test("the quiz is shuffled per player and phase, stable on reload, and carries no answers", () => {
  const a = study.quizFor("u-a", "pre");
  assert.equal(a.length, 15);
  assert.deepEqual(study.quizFor("u-a", "pre"), a);
  assert.notDeepEqual(study.quizFor("u-a", "post").map((q) => q.id), a.map((q) => q.id));
  assert.notDeepEqual(study.quizFor("u-b", "pre").map((q) => q.id), a.map((q) => q.id));
  const text = JSON.stringify(a);
  assert.ok(!/correct|explanation/.test(text));
  for (const q of a) assert.equal(q.options.length, 4);
});

test("scoring counts correct answers and refuses unknown ids", () => {
  assert.equal(study.scoreAnswers(allCorrect()).score, 15);
  assert.equal(study.scoreAnswers({}).score, 0);
  assert.equal(study.scoreAnswers(firstN(7)).score, 7);
  assert.throws(() => study.scoreAnswers({ q99: "a" }), { status: 400 });
  assert.throws(() => study.scoreAnswers({ q01: "z" }), { status: 400 });
});

// ── The participant's flow ───────────────────────────────────

test("consent → pre-test → play → post-test, with the post-test gated on time and attacks", async () => {
  assert.equal((await study.getStatus(UID, { now: T0 })).next, "consent");
  await assert.rejects(study.getQuiz(UID, "pre", { now: T0 }), { status: 403 });

  const consented = await study.giveConsent(UID, true, { now: T0 });
  assert.equal(consented.next, "pre");
  await assert.rejects(study.giveConsent(UID, false, { now: T0 }), { status: 409 });

  const quiz = await study.getQuiz(UID, "pre", { now: T0 });
  assert.equal(quiz.questions.length, 15);
  const pre = await study.submitQuiz(UID, "pre", { answers: firstN(6), durationMs: 120_000 }, { now: T0 + MIN });
  assert.deepEqual(pre, { phase: "pre", score: 6, total: 15 });
  assert.equal(pre.review, undefined); // no answers before the post-test
  await assert.rejects(study.submitQuiz(UID, "pre", { answers: allCorrect() }, { now: T0 + MIN }), { status: 409 });

  // Played 2 attacks, 40 minutes later: not enough attacks yet.
  setPlayed({ "home-1": 2 });
  let status = await study.getStatus(UID, { now: T0 + 41 * MIN });
  assert.equal(status.next, "play");
  assert.equal(status.postStatus.attacksSincePre, 2);
  await assert.rejects(study.getQuiz(UID, "post", { now: T0 + 41 * MIN }), { status: 409 });

  // Three attacks, but only 20 minutes after the pre-test.
  setPlayed({ "home-1": 2, "home-2": 1 });
  status = await study.getStatus(UID, { now: T0 + 21 * MIN });
  assert.equal(status.postStatus.ready, false);
  assert.equal(status.postStatus.minutesLeft, 10);

  status = await study.getStatus(UID, { now: T0 + 31 * MIN });
  assert.equal(status.next, "post");
  const post = await study.submitQuiz(UID, "post", { answers: firstN(12), durationMs: 90_000 }, { now: T0 + 32 * MIN });
  assert.equal(post.score, 12);
  assert.equal(post.preScore, 6);
  assert.equal(post.review.length, 15);
  assert.equal((await study.getStatus(UID, { now: T0 + 33 * MIN })).next, "done");
  assert.deepEqual(store.get(`studyResults/${UID}`).worldAtPost.attacks, 3);
});

test("the study is offered only before the first attack; declining skips it", async () => {
  setPlayed({ "home-1": 1 });
  const status = await study.getStatus(UID, { now: T0 });
  assert.equal(status.offered, false);
  assert.equal(status.next, "none");
  await assert.rejects(study.giveConsent(UID, true, { now: T0 }), { status: 409 });

  store.set(`users/${UID}`, { worldState: {} });
  const declined = await study.giveConsent(UID, false, { now: T0 });
  assert.equal(declined.consent, "declined");
  assert.equal(declined.next, "none");
  await assert.rejects(study.getQuiz(UID, "pre", { now: T0 }), { status: 403 });
});

test("withdrawing keeps the participant out of the summary and export", async () => {
  await study.giveConsent(UID, true, { now: T0 });
  await study.submitQuiz(UID, "pre", { answers: firstN(5) }, { now: T0 });
  assert.equal(study.buildSummary(await study.readAll()).counts.preTaken, 1);
  const out = await study.withdraw(UID, { now: T0 + MIN });
  assert.equal(out.consent, "withdrawn");
  const docs = await study.readAll();
  assert.equal(study.buildSummary(docs).counts.preTaken, 0);
  assert.equal(study.buildCsv(docs).trim().split("\n").length, 1);
});

// ── Admin summary and export ─────────────────────────────────

const participant = (uid, preScore, postScore, preAt) => {
  const pre = study.scoreAnswers(firstN(preScore));
  const post = postScore === null ? null : study.scoreAnswers(firstN(postScore));
  return {
    uid,
    consent: { agreed: true, at: preAt },
    withdrawn: false,
    pre: { ...pre, at: preAt, durationMs: 100_000 },
    post: post && { ...post, at: preAt + 45 * MIN, durationMs: 80_000 },
    worldAtPre: { attacks: 0 },
    worldAtPost: post && { attacks: 5 },
  };
};

test("summary: paired scores, improvement and the t-test", () => {
  const docs = [
    participant("a", 8, 10, T0),
    participant("b", 7, 10, T0 + 1),
    participant("c", 9, 10, T0 + 2),
    participant("d", 6, 10, T0 + 3),
    participant("e", 10, 10, T0 + 4),
    participant("f", 8, 10, T0 + 5),
    participant("g", 5, null, T0 + 6), // no post-test yet: not paired
    { uid: "h", consent: { agreed: false, at: T0 } },
  ];
  const s = study.buildSummary(docs);
  assert.deepEqual(s.counts, { offered: 8, agreed: 7, declined: 1, withdrawn: 0, preTaken: 7, paired: 6 });
  assert.equal(s.pre.mean, 8);
  assert.equal(s.post.mean, 10);
  assert.equal(s.improvement.mean, 2);
  assert.equal(s.tTest.t, 3.464);
  assert.equal(s.tTest.significant, true);
  assert.equal(s.prePct, 53.3);
  assert.equal(s.postPct, 66.7);
  assert.equal(s.medianMinutesBetween, 45);
  assert.equal(s.perQuestion.length, 15);
  assert.equal(s.perQuestion[0].preRate, 1);
  assert.equal(s.perQuestion[10].postRate, 0);
});

test("CSV export is anonymised: participant codes, dates only, no uids", () => {
  const docs = [participant("secret-uid-2", 5, 9, T0 + 10 * MIN), participant("secret-uid-1", 7, 12, T0)];
  const csv = study.buildCsv(docs);
  const [header, first, second] = csv.trim().split("\n");
  assert.ok(header.startsWith("participant,pre_score,post_score,max_score,improvement,pre_date"));
  assert.equal(header.split(",").length, 11 + 30);
  assert.ok(first.startsWith("P001,7,12,15,5,2026-12-01,2026-12-01,45,5,100,80,"));
  assert.ok(second.startsWith("P002,5,9,15,4,"));
  assert.ok(!csv.includes("secret-uid"));
  assert.ok(!/T\d\d:\d\d/.test(csv));
});

// ── Settings on the profile ──────────────────────────────────

test("settings: validated, merged, keys must not clash", async () => {
  assert.ok(settingsSchema.safeParse({ volume: 0.5, textSize: "large", reducedMotion: true }).success);
  assert.ok(!settingsSchema.safeParse({ volume: 2 }).success);
  assert.ok(!settingsSchema.safeParse({ totalScore: 999 }).success);
  const keys = { forward: "KeyW", back: "KeyS", left: "KeyA", right: "KeyD", run: "ShiftLeft", jump: "Space", interact: "KeyE", phone: "KeyP" };
  assert.ok(settingsSchema.safeParse({ keys }).success);
  assert.ok(!settingsSchema.safeParse({ keys: { ...keys, jump: "KeyW" } }).success);

  assert.equal(await getSettings(UID), null);
  await saveSettings(UID, { volume: 0.4 });
  const merged = await saveSettings(UID, { subtitles: false });
  assert.deepEqual(merged, { volume: 0.4, subtitles: false });
  assert.deepEqual(await getSettings(UID), { volume: 0.4, subtitles: false });
});
