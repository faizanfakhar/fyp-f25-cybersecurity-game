// Runs the real attemptService against a tiny in-memory Firestore fake.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { Timestamp } = require("firebase-admin/firestore");

// ─── Minimal Firestore fake ──────────────────────────────────
const store = new Map(); // "collection/id" -> data
let autoId = 0;

const setPath = (obj, dotted, value) => {
  const keys = dotted.split(".");
  let cur = obj;
  keys.slice(0, -1).forEach((key) => { cur[key] = cur[key] || {}; cur = cur[key]; });
  const last = keys[keys.length - 1];
  if (value?.constructor?.name === "ArrayUnionTransform") {
    cur[last] = [...new Set([...(cur[last] || []), ...value.elements])];
  } else {
    cur[last] = value;
  }
};
// Deep-copy plain objects/arrays; keep class instances (Timestamp) as they are.
const clone = (value) => {
  if (Array.isArray(value)) return value.map(clone);
  if (value && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, clone(v)]));
  }
  return value;
};

const docRef = (col, id) => ({
  id,
  async get() { return snap(col, id); },
  async set(data) { store.set(`${col}/${id}`, clone(data)); },
  _update(fields) {
    const data = store.get(`${col}/${id}`);
    for (const [key, value] of Object.entries(fields)) setPath(data, key, value);
  },
});
const snap = (col, id) => {
  const data = store.get(`${col}/${id}`);
  return { id, exists: data !== undefined, data: () => clone(data) };
};
const query = (col, filters = []) => ({
  where: (field, _op, value) => query(col, [...filters, [field, value]]),
  limit: () => query(col, filters),
  async get() {
    const docs = [...store.entries()]
      .filter(([key]) => key.startsWith(`${col}/`))
      .filter(([, data]) => filters.every(([f, v]) => data[f] === v))
      .map(([key]) => snap(col, key.split("/")[1]));
    return { empty: docs.length === 0, docs };
  },
});
const fakeDb = {
  collection: (col) => ({
    doc: (id = `auto${autoId += 1}`) => docRef(col, id),
    ...query(col),
  }),
  async runTransaction(fn) {
    return fn({
      get: (ref) => ref.get(),
      update: (ref, fields) => ref._update(fields),
    });
  },
};

require.cache[path.resolve(__dirname, "../services/firebaseAdmin.js")] = {
  id: "fake", filename: "fake", loaded: true, exports: { db: fakeDb, auth: {} },
};
const svc = require("../services/attemptService");
const { getMission } = require("../content/missions");

const UID = "u1";
const seedUser = (extra = {}) =>
  store.set(`users/${UID}`, { totalScore: 0, missionsCompleted: 0, level: 1, ...extra });
const user = () => store.get(`users/${UID}`);

// Make the next answer look like it took `ms` by moving the attempt clock back.
const age = (attemptId, ms) => {
  const attempt = store.get(`attempts/${attemptId}`);
  const shift = (ts) => Timestamp.fromMillis(ts.toMillis() - ms);
  attempt.startedAt = shift(attempt.startedAt);
  for (const r of Object.values(attempt.responses)) r.answeredAt = shift(r.answeredAt);
};

const playAll = async (missionId, pickCorrect, ms = 1000) => {
  const mission = getMission(missionId);
  const { attemptId } = await svc.startAttempt(UID, missionId);
  for (const item of mission.items) {
    age(attemptId, ms);
    const wrong = mission.options.find((o) => o.id !== item.correctOptionId).id;
    await svc.submitResponse(UID, attemptId, {
      itemId: item.id,
      optionId: pickCorrect(item) ? item.correctOptionId : wrong,
    });
  }
  return { attemptId, result: await svc.submitAttempt(UID, attemptId) };
};

test.beforeEach(() => { store.clear(); seedUser(); });

test("locked missions cannot be started or previewed", async () => {
  await assert.rejects(svc.startAttempt(UID, "healthcare"), { status: 403 });
  await assert.rejects(svc.getMissionForUser(UID, "banking"), { status: 403 });
  assert.ok(await svc.getMissionForUser(UID, "tutorial"));
});

test("catalogue reports locked / unlocked / passed", async () => {
  seedUser({ completedMissionIds: ["tutorial"], missionBest: { tutorial: 150 } });
  const list = await svc.listMissionsForUser(UID);
  const by = Object.fromEntries(list.map((m) => [m.id, m]));
  // Retired missions are not in the catalogue (their history is kept).
  for (const id of ["tutorial", "phishing", "banking"]) assert.equal(by[id], undefined);
  assert.equal(list[0].id, "corporate");
  assert.equal(by.corporate.status, "unlocked");
  assert.equal(by.healthcare.status, "locked");
  assert.deepEqual(by.healthcare.lockedBy, ["corporate"]);
  assert.equal(JSON.stringify(list).includes("correctOptionId"), false);
});

test("a perfect fast run passes, scores, and unlocks the next mission", async () => {
  const { result } = await playAll("corporate", () => true, 1000);
  assert.equal(result.passed, true);
  assert.equal(result.percentage, 100);
  assert.ok(result.score > 0);
  assert.equal(result.unlockedMissionId, "healthcare");
  assert.deepEqual(user().completedMissionIds, ["corporate"]);
  assert.equal(user().totalScore, result.score);
  assert.equal(user().missionsCompleted, 1);
  assert.equal((await svc.startAttempt(UID, "healthcare")).mission.id, "healthcare");
});

test("failing keeps the next mission locked but records the best score", async () => {
  const { result } = await playAll("phishing", () => false);
  assert.equal(result.passed, false);
  assert.equal(result.unlockedMissionId, null);
  assert.equal(user().completedMissionIds, undefined);
  assert.equal(user().missionsCompleted, 0);
  await assert.rejects(svc.startAttempt(UID, "banking"), { status: 403 });
});

test("speed bonus rewards fast answers and fades for slow ones", async () => {
  seedUser({ completedMissionIds: ["tutorial"] });
  const fast = await playAll("phishing", () => true, 1000);
  assert.equal(fast.result.bonusPoints, 4 * 25);
  assert.equal(fast.result.score, 4 * 125);

  store.clear(); seedUser({ completedMissionIds: ["tutorial"] });
  const slow = await playAll("phishing", () => true, 45000);
  assert.equal(slow.result.bonusPoints, 0);
  assert.equal(slow.result.score, 400);
});

test("client-reported time cannot buy a bonus", async () => {
  seedUser({ completedMissionIds: ["tutorial"] });
  const { attemptId } = await svc.startAttempt(UID, "phishing");
  age(attemptId, 60000);
  const item = getMission("phishing").items[0];
  const res = await svc.submitResponse(UID, attemptId, { itemId: 1, optionId: item.correctOptionId, timeMs: 1 });
  assert.equal(res.bonus, 0);
});

test("replays only pay the improvement over the best score", async () => {
  seedUser({ completedMissionIds: ["tutorial"] });
  await playAll("phishing", () => true, 45000); // 400
  assert.equal(user().totalScore, 400);
  const again = await playAll("phishing", () => true, 45000);
  assert.equal(again.result.pointsEarned, 0);
  const faster = await playAll("phishing", () => true, 1000); // 500
  assert.equal(faster.result.pointsEarned, 100);
  assert.equal(user().totalScore, 500);
  assert.equal(user().missionsCompleted, 1);
});

test("an unfinished attempt is resumed with its answers and feedback", async () => {
  seedUser({ completedMissionIds: ["tutorial"] });
  const first = await svc.startAttempt(UID, "phishing");
  const item = getMission("phishing").items[0];
  await svc.submitResponse(UID, first.attemptId, { itemId: 1, optionId: item.correctOptionId });

  const again = await svc.startAttempt(UID, "phishing");
  assert.equal(again.resumed, true);
  assert.equal(again.attemptId, first.attemptId);
  assert.equal(again.answered.length, 1);
  assert.equal(again.answered[0].correctOptionId, item.correctOptionId);
  assert.ok(again.score > 0);
});

test("answers are validated and cannot be changed or skipped", async () => {
  seedUser({ completedMissionIds: ["tutorial"] });
  const { attemptId } = await svc.startAttempt(UID, "phishing");
  await assert.rejects(svc.submitResponse(UID, attemptId, { itemId: 1, optionId: "bogus" }), { status: 400 });
  await assert.rejects(svc.submitResponse(UID, attemptId, { itemId: 99, optionId: "phishing" }), { status: 404 });
  await svc.submitResponse(UID, attemptId, { itemId: 1, optionId: "legitimate" });
  const repeat = await svc.submitResponse(UID, attemptId, { itemId: 1, optionId: "phishing" });
  assert.equal(repeat.alreadyAnswered, true);
  assert.equal(repeat.optionId, "legitimate");
  await assert.rejects(svc.submitAttempt(UID, attemptId), { status: 400 });
  await assert.rejects(svc.submitResponse("other", attemptId, { itemId: 2, optionId: "phishing" }), { status: 403 });
});

test("submitting twice returns the same stored result", async () => {
  const { attemptId, result } = await playAll("tutorial", () => true);
  const second = await svc.submitAttempt(UID, attemptId);
  assert.equal(second.score, result.score);
  assert.equal(second.alreadyCompleted, true);
  assert.equal(user().totalScore, 150);
});

test("badges are awarded once, stored, and reported in the result", async () => {
  const first = await playAll("tutorial", () => true);
  assert.deepEqual(first.result.newBadges.map((b) => b.id), ["fresh_recruit"]);
  assert.deepEqual(user().badgeIds, ["fresh_recruit"]);
  assert.ok(user().badgeEarnedAt.fresh_recruit);

  const again = await playAll("tutorial", () => true);
  assert.deepEqual(again.result.newBadges, []);
  assert.deepEqual(user().badgeIds, ["fresh_recruit"]);
});

test("a perfect fast run earns perfect_run and speed_demon", async () => {
  seedUser({ completedMissionIds: ["tutorial"], badgeIds: ["fresh_recruit"] });
  const { result } = await playAll("phishing", () => true, 1000);
  const ids = result.newBadges.map((b) => b.id).sort();
  assert.deepEqual(ids, ["perfect_run", "speed_demon"]);
});

test("passing after an earlier failure earns comeback_kid", async () => {
  seedUser({ completedMissionIds: ["tutorial"], badgeIds: ["fresh_recruit"] });
  await playAll("phishing", () => false, 45000);
  const { result } = await playAll("phishing", () => true, 45000);
  assert.ok(result.newBadges.some((b) => b.id === "comeback_kid"));
});

test("failing a mission awards no mission badges", async () => {
  seedUser({ completedMissionIds: ["tutorial"], badgeIds: ["fresh_recruit"] });
  const { result } = await playAll("phishing", () => false, 1000);
  assert.deepEqual(result.newBadges, []);
});

test("existing players are backfilled with badges they already qualify for", async () => {
  seedUser({ completedMissionIds: ["tutorial"] }); // passed before badges existed
  const { result } = await playAll("phishing", () => true, 45000);
  assert.ok(result.newBadges.some((b) => b.id === "fresh_recruit"));
});

test("history keeps retired missions' finished attempts, newest first", async () => {
  const first = await playAll("phishing", () => true, 1000); // retired, still in history
  await playAll("corporate", () => false);
  const history = await svc.listAttemptHistory(UID);
  assert.equal(history.length, 2);
  const phishing = history.find((a) => a.missionId === "phishing");
  assert.equal(phishing.retired, true);
  assert.equal(phishing.title, "Phishing Email Detection");
  assert.equal(phishing.passed, true);
  assert.equal(phishing.id, first.attemptId);
  assert.equal(JSON.stringify(history).includes("responses"), false);
});
