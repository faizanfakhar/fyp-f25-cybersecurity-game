// ============================================================
// routes/adminScenarioRoutes.js — AI variant pool review (Phase 8)
// GET    /api/admin/scenarios                   scenarios + pool counts
// POST   /api/admin/scenarios/generate          AI drafts → scenarioPool
// GET    /api/admin/scenarios/pool              ?status=&scenarioId=
// PATCH  /api/admin/scenarios/pool/:id          edit slot values
// POST   /api/admin/scenarios/pool/:id/approve
// POST   /api/admin/scenarios/pool/:id/reject   { reason? }
//
// Admin only; every change is written to adminAuditLogs. The legacy
// mission scenario bank that used these paths went with the missions
// (retired in Phase 6).
// ============================================================

const express = require("express");
const rateLimit = require("express-rate-limit");
const { verifyToken, requireAdmin } = require("../middleware/authMiddleware");
const { asyncHandler } = require("../lib/asyncHandler");
const pool = require("../services/variantPool");

const router = express.Router();

// Generation spends provider quota: a handful a minute is plenty for review.
const generateLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 6,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many generation requests. Wait a minute and try again." },
});

router.use(verifyToken, requireAdmin);

router.get(
  "/",
  asyncHandler(async (req, res) => {
    res.json({ scenarios: await pool.scenarioSummaries() });
  })
);

router.post(
  "/generate",
  generateLimiter,
  asyncHandler(async (req, res) => {
    res.status(201).json(await pool.generate(req.user.uid, req.body));
  })
);

router.get(
  "/pool",
  asyncHandler(async (req, res) => {
    const entries = await pool.list({ status: req.query.status || undefined, scenarioId: req.query.scenarioId || undefined });
    res.json({ entries, total: entries.length });
  })
);

router.patch(
  "/pool/:id",
  asyncHandler(async (req, res) => {
    res.json({ entry: await pool.edit(req.user.uid, req.params.id, req.body) });
  })
);

router.post(
  "/pool/:id/approve",
  asyncHandler(async (req, res) => {
    res.json({ entry: await pool.approve(req.user.uid, req.params.id) });
  })
);

router.post(
  "/pool/:id/reject",
  asyncHandler(async (req, res) => {
    res.json({ entry: await pool.reject(req.user.uid, req.params.id, req.body) });
  })
);

module.exports = router;
