// Admin analytics aggregation (Phase 9). Reveals are produced by the real
// encounter rules, so the aggregation is tested against the stored shapes.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { Timestamp } = require("firebase-admin/firestore");
const { db, store } = require("./helpers/fakeFirestore");

require.cache[path.resolve(__dirname, "../services/firebaseAdmin.js")] = {
  id: "fake", filename: "fake", loaded: true, exports: { db, auth: {} },
};
const analytics = require("../services/analytics");
const rules = require("../services/encounterRules");
const world = require("../services/worldService");
const shop = require("../services/shopService");
const { SCENARIO_BY_ID } = require("../content/scenarios");
const { parseRange, querySchema } = require("../routes/adminAnalyticsRoutes");

const DAY = 24 * 60 * 60 * 1000;
const T0 = Date.parse("2026-12-01T12:00:00Z");

const rendered = (id) => {
  const s = SCENARIO_BY_ID[id];
  return rules.renderScenario(s, s.variants[0].id);
};

/** A finished encounter as worldService stores it. */
const done = ({ uid = "p1", scenarioId, outcome = "blocked", durationMs = 20000, at = T0, platform, reveal = {} }) => ({
  uid,
  scenarioId,
  location: SCENARIO_BY_ID[scenarioId]?.location ?? "home",
  ...(platform ? { platform } : {}),
  completedAt: Timestamp.fromMillis(at),
  result: { outcome, durationMs, debrief: { reveal } },
});

// ATM skimmer (#7, Investigation): flag one piece of evidence, pick the safe action.
const atmReveal = (flagCount) => {
  const d = rendered("street-atm-skimmer").defence;
  const evidence = d.hotspots.filter((h) => h.evidence).map((h) => h.id);
  const safe = d.decision.options.find((o) => o.safe).id;
  return rules.evaluateInvestigation(d, { flagged: evidence.slice(0, flagCount), decisionId: safe });
};

// Phishing inbox (#10, Red-Flag Hunt), scored on the server from the picks.
const huntReveal = (pickCount) => {
  const d = rendered("mail-phishing-inbox").defence;
  const flags = d.hunt.segments.filter((g) => g.flag).map((g) => g.id);
  return rules.evaluateMiniGame(d, { gameId: d.gameId, score: 0, durationMs: 20000, events: [], picks: flags.slice(0, pickCount) }, 60000);
};

test("success rate and time to detect per scenario count blocked runs only", () => {
  const encounters = [
    done({ scenarioId: "home-parcel-smish", durationMs: 10000 }),
    done({ scenarioId: "home-parcel-smish", durationMs: 30000 }),
    done({ scenarioId: "home-parcel-smish", outcome: "breach", durationMs: 999999 }),
    done({ scenarioId: "home-fake-update", outcome: "contained" }),
    done({ scenarioId: "no-longer-exists" }),
  ];
  const rows = analytics.successByScenario(encounters);
  assert.deepEqual(rows.map((r) => r.scenarioId), ["home-parcel-smish", "home-fake-update"]);
  const smish = rows[0];
  assert.equal(smish.attempts, 3);
  assert.equal(smish.blocked, 2);
  assert.equal(smish.breach, 1);
  assert.equal(smish.successRate, 0.667);
  assert.equal(smish.avgDetectMs, 20000); // the breach's duration is not a detection
  assert.equal(smish.attackType, "smishing");
  assert.equal(rows[1].contained, 1);
  assert.equal(rows[1].avgDetectMs, null);
});

test("attack types are grouped across scenarios and sorted by attempts", () => {
  const rows = analytics.successByAttackType([
    done({ scenarioId: "home-parcel-smish" }),
    done({ scenarioId: "mail-phishing-inbox", outcome: "breach" }),
    done({ scenarioId: "plant-spear-phish" }),
    done({ scenarioId: "mail-phishing-inbox" }),
  ]);
  const phishing = rows.find((r) => r.attackType === "phishing");
  assert.equal(rows[0].attackType, "phishing");
  assert.equal(phishing.attempts, 3);
  assert.equal(phishing.successRate, 0.667);
});

test("the funnel counts players who reached and completed each location", () => {
  const users = [
    { uid: "a", worldState: { completed: [] } },
    { uid: "b", worldState: { completed: ["home-router-default", "home-parcel-smish", "home-fake-update", "home-weak-passwords"] } },
    { uid: "c" }, // never played
  ];
  const funnel = analytics.locationFunnel(users);
  const row = (id) => funnel.find((r) => r.location === id);
  assert.deepEqual(funnel.map((r) => r.location), ["home", "street", "mail", "bank", "office", "hospital", "plant"]);
  assert.equal(row("home").reached, 3);
  assert.equal(row("home").completed, 1);
  assert.equal(row("home").completionRate, 0.333);
  assert.equal(row("mail").reached, 0); // needs the Street complete too
  assert.equal(row("mail").completionRate, null);
});

test("most-missed red flags come from Investigation hotspots and Red-Flag Hunt segments", () => {
  const atm = atmReveal(1); // misses every piece of evidence but the first
  const hunt = huntReveal(2);
  const encounters = [
    done({ scenarioId: "street-atm-skimmer", reveal: atm.reveal }),
    done({ scenarioId: "street-atm-skimmer", reveal: atm.reveal }),
    done({ scenarioId: "mail-phishing-inbox", reveal: hunt.reveal }),
    done({ scenarioId: "home-parcel-smish", reveal: { picked: ["x"], options: [] } }), // a Decision has no red flags
  ];
  const flags = analytics.mostMissedRedFlags(encounters);
  const atmFlags = flags.filter((f) => f.scenarioId === "street-atm-skimmer");
  const evidence = atm.reveal.hotspots.filter((h) => h.evidence);
  assert.equal(atmFlags.length, evidence.length - 1);
  assert.ok(atmFlags.every((f) => f.missed === 2 && f.seen === 2 && f.missRate === 1));
  assert.ok(atmFlags.every((f) => f.flagId.startsWith("hotspot:")));
  const huntFlags = flags.filter((f) => f.scenarioId === "mail-phishing-inbox");
  assert.equal(huntFlags.length, hunt.reveal.hunt.segments.filter((g) => g.flag).length - 2);
  assert.ok(huntFlags.every((f) => f.flagId.startsWith("segment:") && f.label.length > 0));
  // Sorted by misses: the two-time misses come first.
  assert.equal(flags[0].missed, 2);
});

test("red flags inside the final event's steps are counted under the step", () => {
  const atm = atmReveal(0);
  const reveal = { final: { steps: [{ id: "atm", outcome: "breach", reveal: atm.reveal }, { id: "call", outcome: "missed", reveal: null }] } };
  const flags = analytics.mostMissedRedFlags([done({ scenarioId: "plant-final-event", outcome: "breach", reveal })]);
  assert.ok(flags.length > 0);
  assert.ok(flags.every((f) => f.scenarioId === "plant-final-event/atm" && f.title === SCENARIO_BY_ID["plant-final-event"].title));
});

test("mini-game scores land in 100-point buckets, with recovery games included", () => {
  const good = huntReveal(99); // every flag: a high score
  const poor = huntReveal(0);
  const recovery = { picked: ["x"], recovery: { score: 640, passScore: 600, maxScore: 1000, recovered: true } };
  const games = analytics.miniGameDistribution([
    done({ scenarioId: "mail-phishing-inbox", reveal: good.reveal }),
    done({ scenarioId: "mail-phishing-inbox", outcome: "breach", reveal: poor.reveal }),
    done({ scenarioId: "mail-invoice-exe", outcome: "contained", reveal: recovery }),
  ]);
  const hunt = games.find((g) => g.gameId === "red-flag-hunt");
  assert.equal(hunt.runs, 2);
  assert.equal(hunt.passed, 1);
  assert.equal(hunt.buckets.length, 10);
  assert.equal(hunt.buckets[9].count, 1);
  assert.equal(hunt.buckets[9].range, "900–1000");
  assert.equal(hunt.buckets[0].count, 1);
  const rec = games.find((g) => g.gameId === SCENARIO_BY_ID["mail-invoice-exe"].defence.recovery.gameId);
  assert.equal(rec.runs, 1);
  assert.equal(rec.buckets[6].count, 1);
  assert.equal(rec.passRate, 1);
});

test("groups and the date range filter encounters, users and purchases", () => {
  const data = {
    encounters: [
      done({ uid: "p1", scenarioId: "home-parcel-smish", at: T0, platform: "mobile" }),
      done({ uid: "p1", scenarioId: "home-fake-update", at: T0 + 2 * DAY }),
      done({ uid: "adm", scenarioId: "home-parcel-smish", at: T0, outcome: "breach" }),
      done({ uid: "ng", scenarioId: "home-parcel-smish", at: T0 - 10 * DAY, platform: "web" }),
    ],
    users: [
      { uid: "p1", role: "player", worldState: { upgrades: ["vpn"] } },
      { uid: "adm", role: "admin", worldState: { upgrades: [] } },
      { uid: "ng", role: "player", worldState: { ngPlus: 1, upgrades: ["vpn", "password-manager"] } },
    ],
    purchases: [
      { uid: "p1", upgradeId: "vpn", at: Timestamp.fromMillis(T0) },
      { uid: "ng", upgradeId: "vpn", at: Timestamp.fromMillis(T0 - 10 * DAY) },
      { uid: "ng", upgradeId: "password-manager", at: Timestamp.fromMillis(T0 - 10 * DAY) },
    ],
  };
  const all = analytics.buildAnalytics(data);
  assert.equal(all.totals.attempts, 4);
  assert.equal(all.totals.players, 3);
  assert.equal(all.upgrades.find((u) => u.upgradeId === "vpn").owned, 2);
  assert.equal(all.upgrades.find((u) => u.upgradeId === "vpn").bought, 2);

  assert.equal(analytics.buildAnalytics(data, { group: "players" }).totals.attempts, 3);
  assert.equal(analytics.buildAnalytics(data, { group: "admins" }).totals.attempts, 1);
  assert.equal(analytics.buildAnalytics(data, { group: "ngplus" }).totals.attempts, 1);

  const mobile = analytics.buildAnalytics(data, { group: "mobile" });
  assert.equal(mobile.totals.attempts, 1);
  assert.equal(mobile.totals.users, 1); // only p1 played on the phone
  // Encounters from before Phase 9 have no platform: they count as web.
  assert.equal(analytics.buildAnalytics(data, { group: "web" }).totals.attempts, 3);

  const ranged = analytics.buildAnalytics(data, { fromMs: T0 - DAY, toMs: T0 + DAY });
  assert.equal(ranged.totals.attempts, 2);
  assert.equal(ranged.totals.users, 2); // ng did not play in the range
  assert.equal(ranged.upgrades.find((u) => u.upgradeId === "vpn").bought, 1);
  assert.equal(ranged.upgrades.find((u) => u.upgradeId === "password-manager").owned, 0);
  assert.equal(ranged.filters.from, new Date(T0 - DAY).toISOString());

  // An unknown group falls back to everyone.
  assert.equal(analytics.buildAnalytics(data, { group: "nope" }).filters.group, "all");
});

test("the payload carries aggregates only: no player ids, e-mails or answer text per player", () => {
  const data = {
    encounters: [done({ uid: "secret-uid-123", scenarioId: "street-atm-skimmer", reveal: atmReveal(1).reveal })],
    users: [{ uid: "secret-uid-123", role: "player", email: "someone@example.com", worldState: {} }],
    purchases: [{ uid: "secret-uid-123", upgradeId: "vpn", at: Timestamp.fromMillis(T0) }],
  };
  const json = JSON.stringify(analytics.buildAnalytics(data));
  assert.ok(!json.includes("secret-uid-123"));
  assert.ok(!json.includes("someone@example.com"));
});

test("query filters: dates are whole UTC days and validated", () => {
  const { fromMs, toMs } = parseRange({ from: "2026-12-01", to: "2026-12-02" });
  assert.equal(new Date(fromMs).toISOString(), "2026-12-01T00:00:00.000Z");
  assert.equal(new Date(toMs).toISOString(), "2026-12-02T23:59:59.999Z");
  assert.deepEqual(parseRange({}), { fromMs: null, toMs: null });
  assert.equal(querySchema.safeParse({ group: "mobile" }).success, true);
  assert.equal(querySchema.safeParse({}).data.group, "all");
  assert.equal(querySchema.safeParse({ from: "01/12/2026" }).success, false);
  assert.equal(querySchema.safeParse({ from: "2026-12-05", to: "2026-12-01" }).success, false);
  assert.equal(querySchema.safeParse({ group: "hackers" }).success, false);
  assert.equal(querySchema.safeParse({ uid: "x" }).success, false); // strict
});

test("encounters record the platform they were armed from", async () => {
  store.clear();
  store.set("users/m1", { totalScore: 0, level: 1 });
  const { encounter } = await world.nextEncounter("m1", "home", { platform: "mobile" });
  assert.equal(store.get(`encounters/${encounter.id}`).platform, "mobile");
  store.set("users/w1", { totalScore: 0, level: 1 });
  const web = await world.nextEncounter("w1", "home", { platform: "something-else" });
  assert.equal(store.get(`encounters/${web.encounter.id}`).platform, "web");
});

test("buying an upgrade writes a purchase row for the analytics", async () => {
  store.clear();
  const completed = ["home-router-default", "home-parcel-smish", "home-fake-update", "home-weak-passwords", "street-usb-drop", "street-atm-skimmer", "street-bank-vishing", "street-qr-sticker", "street-evil-twin", "mail-phishing-inbox", "mail-invoice-exe", "mail-voice-clone"];
  store.set("users/b1", { worldState: { ...rules.defaultWorldState(), completed, meters: { ...rules.defaultWorldState().meters, money: 99999 } } });
  await shop.buy("b1", "vpn");
  const rows = [...store.entries()].filter(([k]) => k.startsWith("purchases/")).map(([, v]) => v);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].uid, "b1");
  assert.equal(rows[0].upgradeId, "vpn");
  assert.ok(rows[0].price > 0);
  assert.ok(rows[0].at.toMillis() > 0);
});
