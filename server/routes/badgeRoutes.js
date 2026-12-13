// ============================================================
// routes/badgeRoutes.js — Badge catalogue with the caller's progress
// GET /api/badges
// ============================================================

const express = require("express");
const { verifyToken } = require("../middleware/authMiddleware");
const { asyncHandler } = require("../lib/asyncHandler");
const { db } = require("../services/firebaseAdmin");
const { BADGES } = require("../content/badges");

const router = express.Router();

const toIso = (value) => (typeof value?.toDate === "function" ? value.toDate().toISOString() : null);

router.get(
  "/",
  verifyToken,
  asyncHandler(async (req, res) => {
    const snap = await db.collection("users").doc(req.user.uid).get();
    const user = snap.exists ? snap.data() : {};
    const held = new Set(Array.isArray(user.badgeIds) ? user.badgeIds : []);
    const badges = BADGES.map((badge) => ({
      ...badge,
      earned: held.has(badge.id),
      earnedAt: toIso(user.badgeEarnedAt?.[badge.id]),
    }));
    res.json({ badges, earnedCount: badges.filter((badge) => badge.earned).length });
  })
);

module.exports = router;
