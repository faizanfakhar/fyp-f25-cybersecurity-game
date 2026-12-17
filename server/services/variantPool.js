// ============================================================
// services/variantPool.js — AI-written scenario variants
// (GAME_PLAN §10, docs/AI.md).
//
//   generate → draft → (edit) → approve | reject
//
// A variant is only the {{slot}} values of a CyberCity scenario; the
// scenario's defence and answers never change, so an approved variant
// can't make a safe choice unsafe. Every draft is checked again here
// against the real scenario schema, every review action is audit-logged,
// and only approved variants ever reach the Attack Director.
// ============================================================

const { Timestamp } = require("firebase-admin/firestore");
const { z } = require("zod");
const { db } = require("./firebaseAdmin");
const aiClient = require("./aiClient");
const { SCENARIO_BY_ID } = require("../content/scenarios");
const { cityScenarioSchema } = require("../content/scenarioSchema");
const rules = require("./encounterRules");

const POOL = "scenarioPool";
const AUDIT = "adminAuditLogs";
const STATUSES = ["draft", "approved", "rejected"];
const CACHE_MS = 60 * 1000;

const httpError = (status, message, details) => {
  const error = new Error(message);
  error.status = status;
  if (details) error.details = details;
  return error;
};

const scenarioOrThrow = (scenarioId) => {
  const scenario = SCENARIO_BY_ID[scenarioId];
  if (!scenario) throw httpError(404, "Unknown scenario.");
  if (scenario.defence.type === "F") throw httpError(400, "The final event re-uses other scenarios and has no variants of its own.");
  return scenario;
};

/** The {{placeholders}} a scenario's text uses: exactly what a variant must fill. */
const slotsOf = (scenario) => {
  const { variants, ...rest } = scenario;
  return [...new Set([...JSON.stringify(rest).matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]))];
};

/** Problems with a set of slot values; empty when the variant is usable. */
const varsIssues = (scenario, vars) => {
  if (!vars || typeof vars !== "object" || Array.isArray(vars)) return ["Variant values must be an object."];
  const slots = slotsOf(scenario);
  const issues = [];
  const extra = Object.keys(vars).filter((k) => !slots.includes(k));
  if (extra.length) issues.push(`Unknown slots: ${extra.join(", ")}.`);
  for (const slot of slots) {
    const value = vars[slot];
    if (typeof value !== "string" || !value.trim()) issues.push(`"${slot}" must be non-empty text.`);
    else if (value.length > 200) issues.push(`"${slot}" is longer than 200 characters.`);
    else if (/\{\{|\}\}/.test(value)) issues.push(`"${slot}" contains a placeholder.`);
  }
  if (issues.length) return issues;
  // The scenario must still be valid with this variant added (log-line
  // formats, hunt segments and so on are checked per variant there).
  const check = cityScenarioSchema.safeParse({
    ...scenario,
    variants: [...scenario.variants, { id: "pool-check", vars }],
  });
  if (!check.success) {
    return check.error.issues.map((x) => `${x.path.join(".")}: ${x.message}`);
  }
  return [];
};

const cleanVars = (vars) =>
  Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, String(v).replace(/\s+/g, " ").trim()]));

/** How a pool variant looks to the player: the same payloads the game gets. */
const previewOf = (scenario, vars) => {
  const rendered = rules.renderScenario(
    { ...scenario, variants: [{ id: "pool-preview", vars }] },
    "pool-preview"
  );
  return {
    story: rendered.story,
    staging: rules.publicStaging(rendered),
    defence: rules.publicDefence(rendered),
  };
};

const toAdmin = (id, data) => {
  const scenario = SCENARIO_BY_ID[data.scenarioId];
  return {
    id,
    scenarioId: data.scenarioId,
    scenarioNumber: scenario?.number ?? null,
    scenarioTitle: scenario?.title ?? data.scenarioId,
    location: scenario?.location ?? null,
    attackType: scenario?.attackType ?? null,
    defenceType: scenario?.defence.type ?? null,
    vars: data.vars,
    status: data.status,
    provider: data.provider,
    model: data.model,
    promptVersion: data.promptVersion,
    createdAt: data.createdAt?.toDate?.().toISOString() ?? null,
    createdBy: data.createdBy ?? null,
    reviewedAt: data.reviewedAt?.toDate?.().toISOString() ?? null,
    reviewedBy: data.reviewedBy ?? null,
    rejectReason: data.rejectReason ?? null,
    edited: Boolean(data.edited),
    issues: scenario ? varsIssues(scenario, data.vars) : ["The scenario no longer exists."],
    preview: scenario ? previewOf(scenario, data.vars) : null,
    // The first content variant, for a side-by-side comparison.
    original: scenario ? { vars: scenario.variants[0].vars, preview: previewOf(scenario, scenario.variants[0].vars) } : null,
  };
};

const audit = (adminUid, action, entryId, extra = {}) =>
  db.collection(AUDIT).doc().set({ action, adminUid, target: `${POOL}/${entryId}`, createdAt: Timestamp.now(), ...extra });

// ── Approved variants for the Director (cached briefly) ──────

const cache = new Map(); // scenarioId -> { at, variants }

const approvedVariants = async (scenarioId) => {
  const hit = cache.get(scenarioId);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.variants;
  const snap = await db.collection(POOL).where("scenarioId", "==", scenarioId).where("status", "==", "approved").get();
  const scenario = SCENARIO_BY_ID[scenarioId];
  const variants = snap.docs
    .map((d) => ({ id: `pool-${d.id}`, vars: d.data().vars, source: "pool" }))
    // Content changes after approval could break an old variant: skip it.
    .filter((v) => scenario && varsIssues(scenario, v.vars).length === 0);
  cache.set(scenarioId, { at: Date.now(), variants });
  return variants;
};

const clearCache = (scenarioId) => (scenarioId ? cache.delete(scenarioId) : cache.clear());

// ── Admin actions ────────────────────────────────────────────

const generateSchema = z.object({
  scenarioId: z.string().trim().min(1).max(60),
  count: z.coerce.number().int().min(1).max(5).default(3),
  difficulty: z.coerce.number().int().min(1).max(3).optional(),
  notes: z.string().trim().max(500).optional(),
});

/** The request the AI service gets: slots with the content variants as examples. */
const generationRequest = (scenario, { count, difficulty, notes }) => ({
  scenarioId: scenario.id,
  title: scenario.title,
  location: scenario.location,
  attackType: scenario.attackType,
  difficulty: difficulty ?? Math.min(3, Math.max(1, scenario.difficulty ?? 2)),
  story: scenario.story ?? "",
  hint: scenario.hint ?? "",
  slots: slotsOf(scenario).map((name) => ({
    name,
    examples: scenario.variants.slice(0, 6).map((v) => String(v.vars[name] ?? "")).filter(Boolean),
  })).filter((slot) => slot.examples.length > 0),
  count,
  ...(notes ? { notes } : {}),
});

const generate = async (adminUid, body) => {
  const input = generateSchema.safeParse(body ?? {});
  if (!input.success) throw httpError(400, "Invalid generation request.", input.error.issues);
  const scenario = scenarioOrThrow(input.data.scenarioId);
  const result = await aiClient.generateVariants(generationRequest(scenario, input.data));

  const drafts = [];
  const dropped = [...(result.dropped || []).map((d) => ({ stage: "ai-service", reasons: d.reasons }))];
  const now = Timestamp.now();
  for (const item of result.variants || []) {
    const vars = cleanVars(item.vars || {});
    const issues = varsIssues(scenario, vars);
    if (issues.length) {
      dropped.push({ stage: "server", reasons: issues });
      continue;
    }
    const ref = db.collection(POOL).doc();
    const data = {
      scenarioId: scenario.id,
      vars,
      status: "draft",
      provider: result.provider || "unknown",
      model: result.model || "unknown",
      promptVersion: result.promptVersion || "unknown",
      createdAt: now,
      createdBy: adminUid,
      reviewedAt: null,
      reviewedBy: null,
      edited: false,
    };
    await ref.set(data);
    drafts.push(toAdmin(ref.id, data));
  }
  await audit(adminUid, "pool.generate", scenario.id, {
    scenarioId: scenario.id,
    created: drafts.map((d) => d.id),
    dropped: dropped.length,
    provider: result.provider || "unknown",
    model: result.model || "unknown",
    promptVersion: result.promptVersion || "unknown",
  });
  return {
    drafts,
    dropped,
    fallback: Boolean(result.fallback),
    error: result.error || null,
    provider: result.provider,
    model: result.model,
    promptVersion: result.promptVersion,
  };
};

const list = async ({ status, scenarioId } = {}) => {
  if (status && !STATUSES.includes(status)) throw httpError(400, "Unknown status.");
  let q = db.collection(POOL);
  if (status) q = q.where("status", "==", status);
  if (scenarioId) q = q.where("scenarioId", "==", scenarioId);
  const snap = await q.get();
  return snap.docs
    .map((d) => toAdmin(d.id, d.data()))
    .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
};

const load = async (id) => {
  const ref = db.collection(POOL).doc(id);
  const snap = await ref.get();
  if (!snap.exists) throw httpError(404, "Pool entry not found.");
  return { ref, data: snap.data() };
};

const editSchema = z.object({ vars: z.record(z.string(), z.string().max(200)) });

/** Edit the slot values. An approved variant goes back to draft for review. */
const edit = async (adminUid, id, body) => {
  const input = editSchema.safeParse(body ?? {});
  if (!input.success) throw httpError(400, "Send { vars } with text values.", input.error.issues);
  const { ref, data } = await load(id);
  const scenario = scenarioOrThrow(data.scenarioId);
  const vars = cleanVars(input.data.vars);
  const issues = varsIssues(scenario, vars);
  if (issues.length) throw httpError(400, "This variant would break the scenario.", issues);
  const changed = Object.keys(vars).filter((k) => vars[k] !== data.vars[k]);
  const update = { vars, edited: true, status: "draft", reviewedAt: null, reviewedBy: null, rejectReason: null };
  await ref.update(update);
  if (data.status === "approved") clearCache(data.scenarioId);
  await audit(adminUid, "pool.edit", id, { scenarioId: data.scenarioId, changed, previousStatus: data.status });
  return toAdmin(id, { ...data, ...update });
};

const approve = async (adminUid, id) => {
  const { ref, data } = await load(id);
  const scenario = scenarioOrThrow(data.scenarioId);
  const issues = varsIssues(scenario, data.vars);
  if (issues.length) throw httpError(400, "Fix this variant before approving it.", issues);
  const update = { status: "approved", reviewedAt: Timestamp.now(), reviewedBy: adminUid, rejectReason: null };
  await ref.update(update);
  clearCache(data.scenarioId);
  await audit(adminUid, "pool.approve", id, { scenarioId: data.scenarioId });
  return toAdmin(id, { ...data, ...update });
};

const rejectSchema = z.object({ reason: z.string().trim().max(300).optional() });

const reject = async (adminUid, id, body) => {
  const input = rejectSchema.safeParse(body ?? {});
  if (!input.success) throw httpError(400, "Invalid reason.", input.error.issues);
  const { ref, data } = await load(id);
  const update = {
    status: "rejected",
    reviewedAt: Timestamp.now(),
    reviewedBy: adminUid,
    rejectReason: input.data.reason || null,
  };
  await ref.update(update);
  if (data.status === "approved") clearCache(data.scenarioId);
  await audit(adminUid, "pool.reject", id, { scenarioId: data.scenarioId, reason: input.data.reason || null });
  return toAdmin(id, { ...data, ...update });
};

/** Scenarios an admin can generate for, with how many pool variants each has. */
const scenarioSummaries = async () => {
  const snap = await db.collection(POOL).get();
  const counts = {};
  for (const d of snap.docs) {
    const { scenarioId, status } = d.data();
    counts[scenarioId] = counts[scenarioId] || { draft: 0, approved: 0, rejected: 0 };
    counts[scenarioId][status] = (counts[scenarioId][status] || 0) + 1;
  }
  return Object.values(SCENARIO_BY_ID)
    .filter((s) => s.defence.type !== "F")
    .sort((a, b) => a.number - b.number)
    .map((s) => ({
      id: s.id,
      number: s.number,
      title: s.title,
      location: s.location,
      attackType: s.attackType,
      defenceType: s.defence.type,
      slots: slotsOf(s),
      contentVariants: s.variants.length,
      pool: counts[s.id] || { draft: 0, approved: 0, rejected: 0 },
    }));
};

module.exports = {
  approve,
  approvedVariants,
  clearCache,
  edit,
  generate,
  generationRequest,
  list,
  previewOf,
  reject,
  scenarioSummaries,
  slotsOf,
  varsIssues,
};
