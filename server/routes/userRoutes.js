// ============================================================
// userRoutes.js — Player routes
// GET /api/users/me — fetch own profile
// GET/PUT /api/me/settings — preferences (Phase 10)
// ============================================================

const express = require("express");
const router  = express.Router();
const { verifyToken } = require("../middleware/authMiddleware");
const { db }          = require("../services/firebaseAdmin");
const { validateBody } = require("../middleware/validate");
const { asyncHandler } = require("../lib/asyncHandler");
const { settingsSchema, getSettings, saveSettings } = require("../services/settingsService");

// GET /api/users/me — Fetch logged-in player's profile
router.get("/me", verifyToken, async (req, res) => {
  try {
    const docRef  = db.collection("users").doc(req.user.uid);
    const docSnap = await docRef.get();
    if (!docSnap.exists) {
      return res.status(404).json({ error: "User document not found." });
    }
    return res.json({ user: docSnap.data() });
  } catch (err) {
    console.error("Profile fetch error:", err);
    return res.status(500).json({ error: "Server error. Please try again." });
  }
});

// GET /api/me/settings — the player's saved preferences (null before the first save)
router.get(
  "/me/settings",
  verifyToken,
  asyncHandler(async (req, res) => res.json({ settings: await getSettings(req.user.uid) }))
);

// PUT /api/me/settings — merge validated preferences into the profile
router.put(
  "/me/settings",
  verifyToken,
  validateBody(settingsSchema),
  asyncHandler(async (req, res) => res.json({ settings: await saveSettings(req.user.uid, req.body) }))
);

module.exports = router;