// ============================================================
// services/analytics.js — admin analytics on CyberCity play
// (Phase 9). Pure aggregation: the route reads finished
// encounters, users and purchases with the Admin SDK, and only
// these summaries reach the browser, never raw documents.
//
//   success rate     per scenario and per attack type
//   time to detect   from "begin" to the verdict, blocked runs only
//   funnel           players who reached / completed each location
//   red flags        evidence players most often missed
//   mini-games       score distribution per game
//   upgrades         owned now, and bought within the range
// ============================================================

const { SCENARIOS, SCENARIO_BY_ID } = require("../content/scenarios");
const { LOCATIONS } = require("../content/locations");
const { UPGRADE_CATALOGUE } = require("../content/upgrades");
const rules = require("./encounterRules");

const GROUPS = Object.freeze(["all", "players", "admins", "ngplus", "mobile", "web"]);
const PLATFORMS = Object.freeze(["mobile", "web"]);
const SCORE_BUCKETS = 10; // 0–99, 100–199, … 900–1000
const TOP_RED_FLAGS = 12;

/** Firestore Timestamp, Date, ISO string or millis → millis (or null). */
const toMillis = (value) => {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value.toMillis === "function") return value.toMillis();
  if (value instanceof Date) return value.getTime();
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? null : ms;
};

const rate = (part, whole) => (whole > 0 ? Math.round((part / whole) * 1000) / 1000 : null);
const mean = (values) => (values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null);

/** Encounters played on before Phase 9 have no platform: they were web. */
const platformOf = (encounter) => (PLATFORMS.includes(encounter.platform) ? encounter.platform : "web");

const inRange = (ms, { fromMs, toMs }) => ms !== null && (fromMs === null || ms >= fromMs) && (toMs === null || ms <= toMs);

/**
 * Which users and encounters a filter keeps.
 * @param {{ group: string, fromMs: number|null, toMs: number|null }} filters
 */
const applyFilters = ({ encounters, users, purchases }, filters) => {
  const { group } = filters;
  const ranged = filters.fromMs !== null || filters.toMs !== null;

  const userGroup = {
    players: (u) => u.role !== "admin",
    admins: (u) => u.role === "admin",
    ngplus: (u) => (u.worldState?.ngPlus || 0) > 0,
  }[group];

  let keptEncounters = encounters.filter((e) => inRange(toMillis(e.completedAt), filters));
  let keptUsers = users;
  if (userGroup) {
    keptUsers = users.filter(userGroup);
    const uids = new Set(keptUsers.map((u) => u.uid));
    keptEncounters = keptEncounters.filter((e) => uids.has(e.uid));
  } else if (PLATFORMS.includes(group)) {
    keptEncounters = keptEncounters.filter((e) => platformOf(e) === group);
  }

  // A platform group, or a date range, narrows the players to those who
  // actually played in it (users carry no platform of their own).
  if (PLATFORMS.includes(group) || ranged) {
    const active = new Set(keptEncounters.map((e) => e.uid));
    keptUsers = keptUsers.filter((u) => active.has(u.uid));
  }

  const uids = new Set(keptUsers.map((u) => u.uid));
  const keptPurchases = purchases.filter((p) => uids.has(p.uid) && inRange(toMillis(p.at), filters));
  return { encounters: keptEncounters, users: keptUsers, purchases: keptPurchases };
};

/** blocked / contained / breach counts and the mean time to detect. */
const tally = () => ({ attempts: 0, blocked: 0, contained: 0, breach: 0, detectMs: [] });
const count = (t, encounter) => {
  const outcome = encounter.result?.outcome;
  t.attempts += 1;
  if (outcome === "blocked") {
    t.blocked += 1;
    const ms = encounter.result?.durationMs;
    if (Number.isFinite(ms) && ms >= 0) t.detectMs.push(ms);
  } else if (outcome === "contained") t.contained += 1;
  else t.breach += 1;
};
const finishTally = ({ detectMs, ...t }) => ({
  ...t,
  successRate: rate(t.blocked, t.attempts),
  avgDetectMs: mean(detectMs),
});

const successByScenario = (encounters) => {
  const byId = new Map();
  for (const e of encounters) {
    if (!SCENARIO_BY_ID[e.scenarioId]) continue;
    if (!byId.has(e.scenarioId)) byId.set(e.scenarioId, tally());
    count(byId.get(e.scenarioId), e);
  }
  return SCENARIOS.filter((s) => byId.has(s.id)).map((s) => ({
    scenarioId: s.id,
    number: s.number,
    title: s.title,
    location: s.location,
    attackType: s.attackType,
    ...finishTally(byId.get(s.id)),
  }));
};

const successByAttackType = (encounters) => {
  const byType = new Map();
  for (const e of encounters) {
    const type = SCENARIO_BY_ID[e.scenarioId]?.attackType;
    if (!type) continue;
    if (!byType.has(type)) byType.set(type, tally());
    count(byType.get(type), e);
  }
  return [...byType.entries()]
    .map(([attackType, t]) => ({ attackType, ...finishTally(t) }))
    .sort((a, b) => b.attempts - a.attempts || a.attackType.localeCompare(b.attackType));
};

/** Players who reached (unlocked) and completed each location, in unlock order. */
const locationFunnel = (users) => {
  const rows = LOCATIONS.map((loc) => ({ location: loc.id, name: loc.name, reached: 0, completed: 0 }));
  for (const u of users) {
    const world = rules.normalizeWorldState(u.worldState);
    const unlocked = rules.unlockedLocations(SCENARIOS, world.completed);
    rules.locationProgress(SCENARIOS, world.completed, unlocked).forEach((p, i) => {
      if (p.unlocked) rows[i].reached += 1;
      if (p.unlocked && p.total > 0 && p.completed >= p.total) rows[i].completed += 1;
    });
  }
  return rows.map((r) => ({ ...r, completionRate: rate(r.completed, r.reached) }));
};

/**
 * Evidence in one judged reveal: Investigation hotspots and Red-Flag
 * Hunt segments, each { id, label, missed }. The final event's steps
 * carry their own reveals.
 */
const evidenceIn = (reveal) => {
  if (!reveal || typeof reveal !== "object") return [];
  const out = [];
  for (const h of Array.isArray(reveal.hotspots) ? reveal.hotspots : []) {
    if (h?.evidence) out.push({ id: `hotspot:${h.id}`, label: h.label, missed: !h.flagged });
  }
  for (const g of Array.isArray(reveal.hunt?.segments) ? reveal.hunt.segments : []) {
    if (g?.flag) out.push({ id: `segment:${g.id}`, label: g.text, missed: !g.picked });
  }
  return out;
};

const finalSteps = (reveal) => (Array.isArray(reveal?.final?.steps) ? reveal.final.steps : []);

const mostMissedRedFlags = (encounters, top = TOP_RED_FLAGS) => {
  const flags = new Map();
  const add = (scenarioId, item) => {
    const key = `${scenarioId}|${item.id}`;
    if (!flags.has(key)) flags.set(key, { scenarioId, flagId: item.id, label: String(item.label ?? "").slice(0, 120), seen: 0, missed: 0 });
    const f = flags.get(key);
    f.seen += 1;
    if (item.missed) f.missed += 1;
  };
  for (const e of encounters) {
    const reveal = e.result?.debrief?.reveal;
    for (const item of evidenceIn(reveal)) add(e.scenarioId, item);
    for (const step of finalSteps(reveal)) for (const item of evidenceIn(step.reveal)) add(`${e.scenarioId}/${step.id}`, item);
  }
  return [...flags.values()]
    .filter((f) => f.missed > 0)
    .map((f) => {
      const scenario = SCENARIO_BY_ID[f.scenarioId.split("/")[0]];
      return { ...f, title: scenario?.title ?? f.scenarioId, missRate: rate(f.missed, f.seen) };
    })
    .sort((a, b) => b.missed - a.missed || b.missRate - a.missRate || a.label.localeCompare(b.label))
    .slice(0, top);
};

/** The mini-game a scored reveal belongs to, if any. */
const miniGameScores = (encounter) => {
  const scenario = SCENARIO_BY_ID[encounter.scenarioId];
  const reveal = encounter.result?.debrief?.reveal;
  if (!scenario || !reveal) return [];
  if (scenario.defence.type === "M" && Number.isFinite(reveal.score)) return [{ gameId: scenario.defence.gameId, score: reveal.score, passed: reveal.score >= (reveal.passScore ?? Infinity) }];
  if (scenario.defence.recovery && Number.isFinite(reveal.recovery?.score)) {
    return [{ gameId: scenario.defence.recovery.gameId, score: reveal.recovery.score, passed: Boolean(reveal.recovery.recovered) }];
  }
  return [];
};

const bucketOf = (score) => Math.min(SCORE_BUCKETS - 1, Math.max(0, Math.floor(score / (1000 / SCORE_BUCKETS))));

const miniGameDistribution = (encounters) => {
  const games = new Map();
  for (const e of encounters) {
    for (const { gameId, score, passed } of miniGameScores(e)) {
      if (!games.has(gameId)) games.set(gameId, { gameId, runs: 0, passed: 0, scores: [], buckets: Array(SCORE_BUCKETS).fill(0) });
      const g = games.get(gameId);
      g.runs += 1;
      if (passed) g.passed += 1;
      g.scores.push(score);
      g.buckets[bucketOf(score)] += 1;
    }
  }
  return [...games.values()]
    .map(({ scores, buckets, ...g }) => ({
      ...g,
      passRate: rate(g.passed, g.runs),
      avgScore: mean(scores),
      buckets: buckets.map((n, i) => ({ range: `${i * 100}–${i === SCORE_BUCKETS - 1 ? 1000 : i * 100 + 99}`, count: n })),
    }))
    .sort((a, b) => b.runs - a.runs || a.gameId.localeCompare(b.gameId));
};

const upgradesBought = (users, purchases) =>
  UPGRADE_CATALOGUE.map((u) => ({
    upgradeId: u.id,
    name: u.name,
    price: u.price,
    owned: users.filter((x) => (x.worldState?.upgrades || []).includes(u.id)).length,
    bought: purchases.filter((p) => p.upgradeId === u.id).length,
  }));

/**
 * The whole analytics payload.
 * @param {{ encounters: object[], users: object[], purchases: object[] }} data
 *   encounters: finished ones ({ uid, scenarioId, location, platform, completedAt, result })
 *   users: { uid, role, worldState }
 *   purchases: { uid, upgradeId, at }
 * @param {{ group?: string, fromMs?: number|null, toMs?: number|null }} filters
 */
const buildAnalytics = (data, filters = {}) => {
  const f = { group: GROUPS.includes(filters.group) ? filters.group : "all", fromMs: filters.fromMs ?? null, toMs: filters.toMs ?? null };
  const { encounters, users, purchases } = applyFilters(
    { encounters: data.encounters || [], users: data.users || [], purchases: data.purchases || [] },
    f
  );
  const overall = tally();
  encounters.forEach((e) => count(overall, e));
  const players = new Set(encounters.map((e) => e.uid));
  return {
    filters: {
      group: f.group,
      from: f.fromMs === null ? null : new Date(f.fromMs).toISOString(),
      to: f.toMs === null ? null : new Date(f.toMs).toISOString(),
    },
    totals: { ...finishTally(overall), players: players.size, users: users.length },
    byScenario: successByScenario(encounters),
    byAttackType: successByAttackType(encounters),
    funnel: locationFunnel(users),
    redFlags: mostMissedRedFlags(encounters),
    miniGames: miniGameDistribution(encounters),
    upgrades: upgradesBought(users, purchases),
    platforms: PLATFORMS.map((p) => ({ platform: p, encounters: encounters.filter((e) => platformOf(e) === p).length })),
  };
};

module.exports = {
  GROUPS,
  PLATFORMS,
  applyFilters,
  buildAnalytics,
  evidenceIn,
  locationFunnel,
  miniGameDistribution,
  mostMissedRedFlags,
  platformOf,
  successByAttackType,
  successByScenario,
  toMillis,
  upgradesBought,
};
