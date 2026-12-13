// ============================================================
// routes/missionRoutes.js — Mission catalogue with lock state
// GET /api/missions — every mission, with the caller's status
// ============================================================

const express = require("express");
const { verifyToken } = require("../middleware/authMiddleware");
const { asyncHandler } = require("../lib/asyncHandler");
const { getMissionForUser, listMissionsForUser } = require("../services/attemptService");

const router = express.Router();

router.get(
  "/",
  verifyToken,
  asyncHandler(async (req, res) => {
    const missions = await listMissionsForUser(req.user.uid);
    res.json({ missions });
  })
);

router.get(
  "/:missionId",
  verifyToken,
  asyncHandler(async (req, res) => {
    res.json(await getMissionForUser(req.user.uid, req.params.missionId));
  })
);

module.exports = router;
