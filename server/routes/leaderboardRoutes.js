// ============================================================
// routes/leaderboardRoutes.js — GET /api/leaderboard
// Top players by score, read with the Admin SDK and trimmed to
// public fields (the browser no longer lists the users collection).
// ============================================================

const express = require("express");
const { verifyToken } = require("../middleware/authMiddleware");
const { asyncHandler } = require("../lib/asyncHandler");
const { db } = require("../services/firebaseAdmin");
const { LEADERBOARD_SIZE, toLeaderboard } = require("../services/leaderboard");

const router = express.Router();

router.get(
  "/",
  verifyToken,
  asyncHandler(async (req, res) => {
    const snap = await db.collection("users").orderBy("totalScore", "desc").limit(LEADERBOARD_SIZE).get();
    const players = toLeaderboard(snap.docs.map((d) => ({ id: d.id, data: d.data() })), req.user.uid);
    res.json({ players });
  })
);

module.exports = router;
