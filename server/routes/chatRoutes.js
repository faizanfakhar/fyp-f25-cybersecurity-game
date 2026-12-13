// ============================================================
// routes/chatRoutes.js — In-game AI assistant (FR-09)
// POST /api/chat
// ============================================================

const express = require("express");
const { z } = require("zod");
const { Timestamp } = require("firebase-admin/firestore");
const { verifyToken } = require("../middleware/authMiddleware");
const { validateBody } = require("../middleware/validate");
const { asyncHandler } = require("../lib/asyncHandler");
const { db } = require("../services/firebaseAdmin");
const aiClient = require("../services/aiClient");

const router = express.Router();

const chatSchema = z.object({
  message: z.string().trim().min(1).max(1000),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().trim().min(1).max(2000),
      })
    )
    .max(20)
    .default([]),
  context: z
    .object({
      module: z.enum(["banking", "corporate", "healthcare", "general"]).optional(),
      missionTitle: z.string().trim().max(200).optional(),
      stage: z.string().trim().max(80).optional(),
      scenarioText: z.string().trim().max(3000).optional(),
      answerLabels: z.array(z.string().trim().max(50)).max(10).default([]),
    })
    .default({}),
});

router.post(
  "/",
  verifyToken,
  validateBody(chatSchema),
  asyncHandler(async (req, res) => {
    const result = await aiClient.chat(req.body);

    try {
      await db.collection("chatLogs").add({
        uid: req.user.uid,
        userMessage: req.body.message,
        aiResponse: result.reply,
        tokensUsed: result.tokensUsed || 0,
        model: result.model || "unknown",
        fallback: Boolean(result.fallback),
        filtered: Boolean(result.filtered),
        context: {
          module: req.body.context.module || null,
          missionTitle: req.body.context.missionTitle || null,
          stage: req.body.context.stage || null,
        },
        timestamp: Timestamp.now(),
      });
    } catch (error) {
      // A logging failure must not block the learner's hint.
      console.error("Chat log write failed:", error.message);
    }

    res.json({
      reply: result.reply,
      model: result.model,
      fallback: Boolean(result.fallback),
      filtered: Boolean(result.filtered),
    });
  })
);

module.exports = router;
