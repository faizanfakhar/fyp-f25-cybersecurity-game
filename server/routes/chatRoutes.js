// ============================================================
// routes/chatRoutes.js — Cyber Buddy, the phone chatbot (Phase 8)
// POST /api/chat  { message, history?, location? }
//   → { reply, aiGenerated, fallback, cached }
//
// The client sends only the question and where the player is; the
// server works out the safe context (services/buddyService.js).
// ============================================================

const express = require("express");
const { verifyToken } = require("../middleware/authMiddleware");
const { asyncHandler } = require("../lib/asyncHandler");
const buddy = require("../services/buddyService");

const router = express.Router();

router.post(
  "/",
  verifyToken,
  asyncHandler(async (req, res) => res.json(await buddy.ask(req.user.uid, req.body)))
);

module.exports = router;
