// ============================================================
// routes/adminAnalyticsRoutes.js — GET /api/admin/analytics
// Reads finished encounters, users and purchases with the Admin
// SDK (field masks keep the reads small) and returns only the
// aggregates built in services/analytics.js.
// ============================================================

const express = require("express");
const { z } = require("zod");
const { verifyToken, requireAdmin } = require("../middleware/authMiddleware");
const { asyncHandler } = require("../lib/asyncHandler");
const { db } = require("../services/firebaseAdmin");
const { GROUPS, buildAnalytics } = require("../services/analytics");

const router = express.Router();

// Upper bound on documents read per request; the payload says when it was hit.
const MAX_ENCOUNTERS = 5000;
const MAX_PURCHASES = 5000;
const DAY_MS = 24 * 60 * 60 * 1000;

const dateParam = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD.")
  .optional();

const querySchema = z
  .object({ from: dateParam, to: dateParam, group: z.enum(GROUPS).default("all") })
  .strict()
  .refine((q) => !q.from || !q.to || q.from <= q.to, { message: "`from` must be on or before `to`." });

/** YYYY-MM-DD → the range's first / last millisecond (UTC). */
const parseRange = ({ from, to }) => ({
  fromMs: from ? Date.parse(`${from}T00:00:00.000Z`) : null,
  toMs: to ? Date.parse(`${to}T00:00:00.000Z`) + DAY_MS - 1 : null,
});

// Only finished encounters have a completedAt timestamp (armed and active
// ones hold null, which a timestamp range never matches), so one range on
// that field selects them with Firestore's automatic single-field index.
const readEncounters = async ({ fromMs, toMs }) => {
  let q = db.collection("encounters").where("completedAt", ">=", new Date(fromMs ?? 0));
  if (toMs !== null) q = q.where("completedAt", "<=", new Date(toMs));
  const snap = await q
    .orderBy("completedAt", "desc")
    .limit(MAX_ENCOUNTERS)
    .select("uid", "scenarioId", "location", "platform", "status", "completedAt", "result.outcome", "result.durationMs", "result.debrief.reveal")
    .get();
  const encounters = snap.docs.map((d) => d.data()).filter((e) => e.status === "done" && e.result);
  return { encounters, truncated: snap.size >= MAX_ENCOUNTERS };
};

const readUsers = async () => {
  const snap = await db.collection("users").select("role", "worldState.completed", "worldState.upgrades", "worldState.ngPlus").get();
  return snap.docs.map((d) => ({ uid: d.id, ...d.data() }));
};

const readPurchases = async ({ fromMs, toMs }) => {
  let q = db.collection("purchases");
  if (fromMs !== null) q = q.where("at", ">=", new Date(fromMs));
  if (toMs !== null) q = q.where("at", "<=", new Date(toMs));
  const snap = await q.orderBy("at", "desc").limit(MAX_PURCHASES).get();
  return snap.docs.map((d) => d.data());
};

router.get(
  "/",
  verifyToken,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const parsed = querySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid filters.", details: parsed.error.issues.map((i) => i.message) });
    }
    const range = parseRange(parsed.data);
    const [{ encounters, truncated }, users, purchases] = await Promise.all([readEncounters(range), readUsers(), readPurchases(range)]);
    const analytics = buildAnalytics({ encounters, users, purchases }, { group: parsed.data.group, ...range });
    return res.json({ ...analytics, truncated, generatedAt: new Date().toISOString() });
  })
);

module.exports = router;
module.exports.parseRange = parseRange;
module.exports.querySchema = querySchema;
