// Cyber Buddy and debrief tips (Phase 8): safe context worked out on the
// server, caching, per-player rate limits and fixed-tip fallbacks.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { db, store } = require("./helpers/fakeFirestore");

require.cache[path.resolve(__dirname, "../services/firebaseAdmin.js")] = {
  id: "fake", filename: "fake", loaded: true, exports: { db, auth: {} },
};
const ai = { buddy: [], tip: [], buddyReply: null, tipReply: null };
require.cache[path.resolve(__dirname, "../services/aiClient.js")] = {
  id: "fake-ai", filename: "fake-ai", loaded: true,
  exports: {
    buddy: async (payload) => {
      ai.buddy.push(payload);
      if (ai.buddyReply instanceof Error) throw ai.buddyReply;
      return ai.buddyReply;
    },
    tip: async (payload) => {
      ai.tip.push(payload);
      if (ai.tipReply instanceof Error) throw ai.tipReply;
      return ai.tipReply;
    },
  },
};
const buddy = require("../services/buddyService");
const { fixedTip, FIXED_TIPS } = require("../content/tips");
const { CITY_ATTACK_TYPES } = require("../content/scenarioSchema");

const UID = "p1";
const ok = (reply) => ({ reply, model: "test-model", fallback: false, filtered: false });

test.beforeEach(() => {
  store.clear();
  buddy.resetForTests();
  ai.buddy = [];
  ai.tip = [];
  ai.buddyReply = ok("Check the sender's real address before anything else.");
  ai.tipReply = { tip: "Call back on a number you already have.", model: "m", provider: "groq", promptVersion: "tip.v1", fallback: false };
  store.set(`users/${UID}`, { worldState: { open: {}, typeStats: {} } });
});

const openEncounter = (status = "active", scenarioId = "street-bank-vishing") => {
  store.set("encounters/e1", { uid: UID, scenarioId, status, result: null });
  store.get(`users/${UID}`).worldState.open.street = "e1";
};

test("Cyber Buddy answers and marks the reply as AI-generated", async () => {
  const out = await buddy.ask(UID, { message: "What is smishing?" });
  assert.equal(out.reply, "Check the sender's real address before anything else.");
  assert.equal(out.aiGenerated, true);
  assert.equal(out.cached, false);
  const logs = [...store.keys()].filter((k) => k.startsWith("chatLogs/"));
  assert.equal(logs.length, 1);
});

test("the context comes from the server: attack type and open flag, never an answer", async () => {
  openEncounter("active");
  await buddy.ask(UID, { message: "Is this caller real?", location: "street" });
  const sent = ai.buddy[0];
  assert.deepEqual(
    { location: sent.context.location, attackType: sent.context.attackType, open: sent.context.encounterOpen },
    { location: "street", attackType: "vishing", open: true }
  );
  assert.deepEqual(sent.context.answerLabels, buddy.ANSWER_LABELS);
  const text = JSON.stringify(sent);
  for (const secret of ['"safe":', "correct", "evidence", "passScore", "nodes"]) assert.ok(!text.includes(secret), secret);
});

test("no open attack: no answer filtering, no attack type", async () => {
  openEncounter("done");
  await buddy.ask(UID, { message: "How do I spot vishing?", location: "street" });
  assert.equal(ai.buddy[0].context.encounterOpen, false);
  assert.equal(ai.buddy[0].context.attackType, null);
  assert.deepEqual(ai.buddy[0].context.answerLabels, []);
});

test("the client can't send its own context", async () => {
  await assert.rejects(buddy.ask(UID, { message: "hi", location: "moon" }), { status: 400 });
  await buddy.ask(UID, { message: "hi", context: { answerLabels: [], encounterOpen: false, attackType: "x" } });
  assert.equal(ai.buddy[0].context.attackType, null);
});

test("common first questions are cached; follow-ups are not", async () => {
  await buddy.ask(UID, { message: "What is MFA fatigue?" });
  const again = await buddy.ask(UID, { message: "what is  MFA fatigue" });
  assert.equal(again.cached, true);
  assert.equal(ai.buddy.length, 1);
  await buddy.ask(UID, { message: "What is MFA fatigue?", history: [{ role: "user", content: "hi" }] });
  assert.equal(ai.buddy.length, 2);
});

test("the cache is per attack context", async () => {
  await buddy.ask(UID, { message: "Any tips?" });
  openEncounter("active");
  await buddy.ask(UID, { message: "Any tips?", location: "street" });
  assert.equal(ai.buddy.length, 2);
});

test("each player is rate-limited per minute", async () => {
  for (let i = 0; i < buddy.LIMITS.perMinute; i += 1) await buddy.ask(UID, { message: `question ${i}` });
  await assert.rejects(buddy.ask(UID, { message: "one more" }), { status: 429 });
  await buddy.ask("someone-else", { message: "fine" });
});

test("AI service down: a fixed tip for the nearby attack type", async () => {
  openEncounter("active");
  ai.buddyReply = Object.assign(new Error("down"), { status: 502 });
  const out = await buddy.ask(UID, { message: "help", location: "street" });
  assert.equal(out.reply, fixedTip("vishing"));
  assert.equal(out.aiGenerated, false);
  assert.equal(out.fallback, true);
});

test("every city attack type has a fixed tip", () => {
  for (const type of CITY_ATTACK_TYPES) assert.ok(FIXED_TIPS[type], type);
});

// ── Debrief tips ─────────────────────────────────────────────

const doneEncounter = (outcome = "breach") =>
  store.set("encounters/d1", { uid: UID, scenarioId: "street-bank-vishing", status: "done", result: { outcome } });

test("tips only come after the verdict, for the encounter's owner", async () => {
  openEncounter("active");
  await assert.rejects(buddy.debriefTip(UID, "e1"), { status: 409 });
  doneEncounter();
  await assert.rejects(buddy.debriefTip("other", "d1"), { status: 403 });
  await assert.rejects(buddy.debriefTip(UID, "missing"), { status: 404 });
});

test("the first tip is generated, then served from the cache", async () => {
  doneEncounter("breach");
  store.get(`users/${UID}`).worldState.typeStats.vishing = { attempts: 4, blocked: 1 };
  const first = await buddy.debriefTip(UID, "d1");
  assert.equal(first.source, "ai");
  assert.deepEqual(
    { attackType: ai.tip[0].attackType, outcome: ai.tip[0].outcome, band: ai.tip[0].successBand },
    { attackType: "vishing", outcome: "breach", band: "low" }
  );
  assert.ok(store.get("tipCache/vishing__breach__low"));
  const second = await buddy.debriefTip(UID, "d1");
  assert.equal(second.source, "cache");
  assert.equal(ai.tip.length, 1);
});

test("a contained breach counts as a breach for the tip", async () => {
  doneEncounter("contained");
  await buddy.debriefTip(UID, "d1");
  assert.equal(ai.tip[0].outcome, "breach");
});

test("AI failure or fallback: the stored tip, nothing cached", async () => {
  doneEncounter("blocked");
  ai.tipReply = Object.assign(new Error("timeout"), { status: 504 });
  const out = await buddy.debriefTip(UID, "d1");
  assert.deepEqual(out, { tip: fixedTip("vishing"), source: "stored", aiGenerated: false });
  ai.tipReply = { tip: fixedTip("vishing"), fallback: true };
  await buddy.debriefTip(UID, "d1");
  assert.equal([...store.keys()].filter((k) => k.startsWith("tipCache/")).length, 0);
});
