// ============================================================
// routes/attemptRoutes.js — Server-authoritative mission attempts
// ============================================================

const express = require("express");
const { z } = require("zod");
const { verifyToken } = require("../middleware/authMiddleware");
const { validateBody } = require("../middleware/validate");
const { asyncHandler } = require("../lib/asyncHandler");
const { startAttempt, submitResponse, submitAttempt, listAttemptHistory } = require("../services/attemptService");

const router = express.Router();

const startSchema = z.object({
  missionId: z.string().trim().min(1).max(80),
});

const responseSchema = z.object({
  itemId: z.union([z.string().min(1), z.number().int()]),
  optionId: z.string().trim().min(1).max(40),
  timeMs: z.number().int().min(0).max(60 * 60 * 1000).optional().default(0),
});

// Finished attempts, retired missions included (profile history).
router.get(
  "/history",
  verifyToken,
  asyncHandler(async (req, res) => res.json({ attempts: await listAttemptHistory(req.user.uid) }))
);

router.post(
  "/",
  verifyToken,
  validateBody(startSchema),
  asyncHandler(async (req, res) => {
    const result = await startAttempt(req.user.uid, req.body.missionId);
    res.status(201).json(result);
  })
);

router.post(
  "/:attemptId/responses",
  verifyToken,
  validateBody(responseSchema),
  asyncHandler(async (req, res) => {
    const result = await submitResponse(req.user.uid, req.params.attemptId, req.body);
    res.json(result);
  })
);

router.post(
  "/:attemptId/submit",
  verifyToken,
  asyncHandler(async (req, res) => {
    const result = await submitAttempt(req.user.uid, req.params.attemptId);
    res.json(result);
  })
);

module.exports = router;
