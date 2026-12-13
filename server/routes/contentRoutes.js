// ============================================================
// routes/contentRoutes.js — Player-facing published content
//
// Only published scenarios are returned, and answer keys,
// explanations, and clues are stripped by the service.
// ============================================================

const express = require("express");
const { verifyToken } = require("../middleware/authMiddleware");
const { asyncHandler } = require("../lib/asyncHandler");
const {
  getPublishedScenario,
  listPublishedScenarios,
} = require("../services/scenarioService");

const router = express.Router();

router.use(verifyToken);

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const scenarios = await listPublishedScenarios({ module: req.query.module });
    res.json({ scenarios, total: scenarios.length });
  })
);

router.get(
  "/:scenarioId",
  asyncHandler(async (req, res) => {
    const scenario = await getPublishedScenario(req.params.scenarioId);
    res.json({ scenario });
  })
);

module.exports = router;
