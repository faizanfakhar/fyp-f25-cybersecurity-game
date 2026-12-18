// AI variant pool (Phase 8): generate → draft → edit → approve/reject,
// audit logs, and the Director serving approved variants. Runs against
// the in-memory Firestore fake with a scripted AI client.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { db, store } = require("./helpers/fakeFirestore");

require.cache[path.resolve(__dirname, "../services/firebaseAdmin.js")] = {
  id: "fake", filename: "fake", loaded: true, exports: { db, auth: {} },
};
const ai = { next: null, calls: [] };
require.cache[path.resolve(__dirname, "../services/aiClient.js")] = {
  id: "fake-ai", filename: "fake-ai", loaded: true,
  exports: {
    generateVariants: async (payload) => {
      ai.calls.push(payload);
      if (ai.next instanceof Error) throw ai.next;
      return ai.next;
    },
  },
};
const pool = require("../services/variantPool");
const world = require("../services/worldService");
const { SCENARIO_BY_ID } = require("../content/scenarios");

const ADMIN = "admin1";
const MAIL = SCENARIO_BY_ID["mail-phishing-inbox"];
const audits = () => [...store.entries()].filter(([k]) => k.startsWith("adminAuditLogs/")).map(([, v]) => v);

/** Slot values for the Mail Centre phishing email, changed from variant 1. */
const mailVars = (n) => ({
  ...MAIL.variants[0].vars,
  fromName: `Chenab Couriers ${n}`,
  from: `desk${n}@chenab-couriers-help.net`,
  link: `Track it: http://chenab-track-${n}.top/parcel`,
});

const aiReply = (variants, extra = {}) => ({
  variants: variants.map((vars) => ({ vars })),
  dropped: [],
  provider: "groq",
  model: "test-model",
  promptVersion: "variants.v1",
  fallback: false,
  ...extra,
});

test.beforeEach(() => {
  store.clear();
  pool.clearCache();
  ai.calls = [];
  ai.next = null;
});

test("slots are exactly the placeholders the scenario uses", () => {
  const slots = pool.slotsOf(MAIL);
  assert.ok(slots.includes("fromName") && slots.includes("link"));
  for (const slot of slots) assert.ok(slot in MAIL.variants[0].vars, slot);
});

test("the generation request carries slots with the content variants as examples", () => {
  const req = pool.generationRequest(MAIL, { count: 3 });
  assert.equal(req.scenarioId, MAIL.id);
  assert.equal(req.attackType, "phishing");
  const link = req.slots.find((s) => s.name === "link");
  assert.equal(link.examples.length, MAIL.variants.length);
  assert.ok(!JSON.stringify(req).includes('"flag"'), "no answer key goes to the AI");
});

test("generate saves valid drafts with provenance and audits it", async () => {
  ai.next = aiReply([mailVars(1), mailVars(2), mailVars(3)]);
  const out = await pool.generate(ADMIN, { scenarioId: MAIL.id, count: 3 });
  assert.equal(out.drafts.length, 3);
  const doc = store.get(`scenarioPool/${out.drafts[0].id}`);
  assert.equal(doc.status, "draft");
  assert.equal(doc.provider, "groq");
  assert.equal(doc.model, "test-model");
  assert.equal(doc.promptVersion, "variants.v1");
  assert.ok(doc.createdAt);
  assert.equal(doc.createdBy, ADMIN);
  // The preview is the player's view: the rendered email, no flags.
  const preview = out.drafts[0].preview;
  assert.equal(preview.defence.type, "M");
  assert.ok(JSON.stringify(preview).includes("Chenab Couriers 1"));
  assert.ok(!JSON.stringify(preview.defence).includes('"flag"'));
  assert.equal(audits()[0].action, "pool.generate");
  assert.equal(audits()[0].created.length, 3);
});

test("generate re-checks drafts against the scenario and drops broken ones", async () => {
  const missing = mailVars(2);
  delete missing.link;
  ai.next = aiReply([mailVars(1), missing, { ...mailVars(3), extra: "x" }]);
  const out = await pool.generate(ADMIN, { scenarioId: MAIL.id, count: 3 });
  assert.equal(out.drafts.length, 1);
  assert.equal(out.dropped.length, 2);
  assert.ok(out.dropped.every((d) => d.stage === "server"));
});

test("a log-line variant that breaks the time|level|source|user|event format is dropped", async () => {
  const siem = SCENARIO_BY_ID["office-siem-triage"];
  const slot = pool.slotsOf(siem).find((s) => String(siem.variants[0].vars[s]).split("|").length === 5);
  assert.ok(slot, "the SIEM scenario has log-line slots");
  const issues = pool.varsIssues(siem, { ...siem.variants[0].vars, [slot]: "not a log line" });
  assert.ok(issues.length > 0);
});

test("provider unavailable: nothing saved, the reason comes back", async () => {
  ai.next = aiReply([], { fallback: true, provider: "none", model: "none", error: "No AI provider is configured." });
  const out = await pool.generate(ADMIN, { scenarioId: MAIL.id });
  assert.equal(out.drafts.length, 0);
  assert.equal(out.fallback, true);
  assert.match(out.error, /No AI provider/);
});

test("generate refuses the final event and unknown scenarios", async () => {
  await assert.rejects(pool.generate(ADMIN, { scenarioId: "plant-final-event" }), { status: 400 });
  await assert.rejects(pool.generate(ADMIN, { scenarioId: "nope" }), { status: 404 });
  await assert.rejects(pool.generate(ADMIN, { scenarioId: MAIL.id, count: 9 }), { status: 400 });
});

test("edit, approve and reject are validated and audit-logged", async () => {
  ai.next = aiReply([mailVars(1), mailVars(2)]);
  const { drafts } = await pool.generate(ADMIN, { scenarioId: MAIL.id, count: 2 });
  const [a, b] = drafts;

  await assert.rejects(pool.edit(ADMIN, a.id, { vars: { ...a.vars, link: "" } }), { status: 400 });
  const edited = await pool.edit(ADMIN, a.id, { vars: { ...a.vars, fromName: "Jhelum Parcel Desk" } });
  assert.equal(edited.vars.fromName, "Jhelum Parcel Desk");
  assert.equal(edited.edited, true);

  const approved = await pool.approve(ADMIN, a.id);
  assert.equal(approved.status, "approved");
  assert.equal(store.get(`scenarioPool/${a.id}`).reviewedBy, ADMIN);

  const rejected = await pool.reject(ADMIN, b.id, { reason: "Too similar to variant 3" });
  assert.equal(rejected.status, "rejected");
  assert.equal(rejected.rejectReason, "Too similar to variant 3");

  // Editing an approved variant sends it back for review.
  const back = await pool.edit(ADMIN, a.id, { vars: { ...edited.vars, fromName: "Jhelum Parcels" } });
  assert.equal(back.status, "draft");

  const actions = audits().map((x) => x.action);
  assert.deepEqual(actions, ["pool.generate", "pool.edit", "pool.approve", "pool.reject", "pool.edit"]);
  assert.ok(audits().every((x) => x.adminUid === ADMIN && x.createdAt));

  const drafts2 = await pool.list({ status: "draft" });
  assert.equal(drafts2.length, 1);
  await assert.rejects(pool.list({ status: "weird" }), { status: 400 });
  await assert.rejects(pool.approve(ADMIN, "missing"), { status: 404 });
});

test("approvedVariants returns only approved, still-valid entries", async () => {
  ai.next = aiReply([mailVars(1), mailVars(2)]);
  const { drafts } = await pool.generate(ADMIN, { scenarioId: MAIL.id, count: 2 });
  await pool.approve(ADMIN, drafts[0].id);
  const list = await pool.approvedVariants(MAIL.id);
  assert.deepEqual(list.map((v) => v.id), [`pool-${drafts[0].id}`]);
  assert.equal(list[0].source, "pool");
});

test("scenario summaries list every non-final scenario with pool counts", async () => {
  ai.next = aiReply([mailVars(1)]);
  await pool.generate(ADMIN, { scenarioId: MAIL.id, count: 1 });
  const all = await pool.scenarioSummaries();
  assert.equal(all.length, Object.keys(SCENARIO_BY_ID).length - 1);
  assert.deepEqual(all.find((s) => s.id === MAIL.id).pool, { draft: 1, approved: 0, rejected: 0 });
});

// ── The Director serves approved variants ────────────────────

const UID = "player1";

/** A player at the Mail Centre with only #10 left to play there. */
const setupMailPlayer = () => {
  store.set(`users/${UID}`, {
    totalScore: 0,
    level: 1,
    worldState: {
      completed: SCENARIO_BY_ID ? Object.values(SCENARIO_BY_ID).filter((s) => ["home", "street"].includes(s.location)).map((s) => s.id).concat(["mail-invoice-exe", "mail-voice-clone"]) : [],
      played: { "mail-invoice-exe": 1, "mail-voice-clone": 1 },
    },
  });
};

test("the Director can serve an approved AI variant and the encounter keeps it", async () => {
  ai.next = aiReply([mailVars(7)]);
  const { drafts } = await pool.generate(ADMIN, { scenarioId: MAIL.id, count: 1 });
  await pool.approve(ADMIN, drafts[0].id);
  setupMailPlayer();

  // rng 0.999 picks the last candidate: the pool variant comes after the content ones.
  const { encounter } = await world.nextEncounter(UID, "mail", { rng: () => 0.999 });
  assert.equal(encounter.scenarioId, MAIL.id);
  const stored = store.get(`encounters/${encounter.id}`);
  assert.equal(stored.variantId, `pool-${drafts[0].id}`);
  assert.equal(stored.poolVariant.vars.fromName, "Chenab Couriers 7");

  // Begin renders the stored variant even if the pool entry is rejected meanwhile.
  await pool.reject(ADMIN, drafts[0].id, {});
  const begun = await world.beginEncounter(UID, encounter.id);
  assert.ok(JSON.stringify(begun.defence).includes("Chenab Couriers 7"));
});

test("without approved variants the Director uses the content variants", async () => {
  ai.next = aiReply([mailVars(8)]);
  await pool.generate(ADMIN, { scenarioId: MAIL.id, count: 1 }); // a draft only
  setupMailPlayer();
  const { encounter } = await world.nextEncounter(UID, "mail", { rng: () => 0.999 });
  const stored = store.get(`encounters/${encounter.id}`);
  assert.ok(MAIL.variants.some((v) => v.id === stored.variantId));
  assert.equal(stored.poolVariant, undefined);
});
