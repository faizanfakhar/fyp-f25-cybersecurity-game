// ============================================================
// routes/adminScenarioRoutes.js — Scenario authoring and review
// GET    /api/admin/scenarios
// POST   /api/admin/scenarios
// POST   /api/admin/scenarios/generate
// GET    /api/admin/scenarios/:id
// PATCH  /api/admin/scenarios/:id
// PATCH  /api/admin/scenarios/:id/status
// DELETE /api/admin/scenarios/:id
// ============================================================

const express = require("express");
const { verifyToken, requireAdmin } = require("../middleware/authMiddleware");
const { asyncHandler } = require("../lib/asyncHandler");
const {
  createScenario,
  deleteScenario,
  generateScenarioDrafts,
  getAdminScenario,
  listAdminScenarios,
  updateScenario,
  updateScenarioStatus,
} = require("../services/scenarioService");

const router = express.Router();

router.use(verifyToken, requireAdmin);

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const scenarios = await listAdminScenarios({
      status: req.query.status,
      module: req.query.module,
    });
    res.json({ scenarios, total: scenarios.length });
  })
);

router.post(
  "/",
  asyncHandler(async (req, res) => {
    const scenario = await createScenario(req.body, req.user.uid);
    res.status(201).json({ scenario });
  })
);

router.post(
  "/generate",
  asyncHandler(async (req, res) => {
    const result = await generateScenarioDrafts(req.body, req.user.uid);
    res.status(201).json(result);
  })
);

router.get(
  "/:scenarioId",
  asyncHandler(async (req, res) => {
    const scenario = await getAdminScenario(req.params.scenarioId);
    res.json({ scenario });
  })
);

router.patch(
  "/:scenarioId",
  asyncHandler(async (req, res) => {
    const scenario = await updateScenario(req.params.scenarioId, req.body, req.user.uid);
    res.json({ scenario });
  })
);

router.patch(
  "/:scenarioId/status",
  asyncHandler(async (req, res) => {
    const scenario = await updateScenarioStatus(
      req.params.scenarioId,
      req.body,
      req.user.uid
    );
    res.json({ scenario });
  })
);

router.delete(
  "/:scenarioId",
  asyncHandler(async (req, res) => {
    const result = await deleteScenario(req.params.scenarioId);
    res.json(result);
  })
);

module.exports = router;
