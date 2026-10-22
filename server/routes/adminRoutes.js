// ============================================================
// adminRoutes.js — Admin routes (protected)
// GET /api/admin/users  — List all users
// GET /api/admin/stats  — Platform statistics
// ============================================================

const express = require("express");
const router  = express.Router();
const { verifyToken, requireAdmin } = require("../middleware/authMiddleware");
const { db } = require("../services/firebaseAdmin");

// GET /api/admin/users — Fetch all users (most recent 10)
router.get("/users", verifyToken, requireAdmin, async (req, res) => {
  try {
    const snapshot = await db
      .collection("users")
      .orderBy("createdAt", "desc")
      .limit(10)
      .get();

    const users = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
      createdAt: doc.data().createdAt?.toDate?.()?.toISOString() || null,
    }));

    return res.json({ users, total: users.length });
  } catch (err) {
    console.error("Users fetch error:", err);
    return res.status(500).json({ error: "Failed to fetch users." });
  }
});

const toDate = (value) => {
  if (!value) return null;
  if (typeof value.toDate === "function") return value.toDate();
  return new Date(value);
};

const dayLabel = (date) =>
  new Intl.DateTimeFormat("en-US", { weekday: "short" }).format(date);

// GET /api/admin/stats — Platform statistics + 7-day activity
router.get("/stats", verifyToken, requireAdmin, async (req, res) => {
  try {
    const snapshot = await db.collection("users").get();
    const allUsers = snapshot.docs.map((d) => d.data());

    const totalUsers    = allUsers.length;
    const totalMissions = allUsers.reduce((sum, u) => sum + (u.missionsCompleted || 0), 0);
    const totalScore    = allUsers.reduce((sum, u) => sum + (u.totalScore || 0), 0);
    const avgScore      = totalUsers > 0 ? Math.round(totalScore / totalUsers) : 0;
    const activePlayers = allUsers.filter((u) => u.isActive).length;

    // Build the last 7 calendar days from real attempts and registrations.
    let weeklyActivity = [];
    try {
      const since = new Date();
      since.setHours(0, 0, 0, 0);
      since.setDate(since.getDate() - 6);

      const [attemptsSnap, usersSnap] = await Promise.all([
        db
          .collection("attempts")
          .where("status", "==", "completed")
          .where("completedAt", ">=", since)
          .get(),
        db.collection("users").where("createdAt", ">=", since).get(),
      ]);

      const days = Array.from({ length: 7 }, (_, offset) => {
        const date = new Date(since);
        date.setDate(since.getDate() + offset);
        return { day: dayLabel(date), users: 0, missions: 0, key: date.toDateString() };
      });
      const byKey = new Map(days.map((day) => [day.key, day]));

      attemptsSnap.docs.forEach((doc) => {
        const date = toDate(doc.data().completedAt);
        const bucket = date && byKey.get(date.toDateString());
        if (bucket) bucket.missions += 1;
      });
      usersSnap.docs.forEach((doc) => {
        const date = toDate(doc.data().createdAt);
        const bucket = date && byKey.get(date.toDateString());
        if (bucket) bucket.users += 1;
      });

      weeklyActivity = days.map(({ day, users, missions }) => ({ day, users, missions }));
    } catch (activityError) {
      console.error("Weekly activity error:", activityError.message);
    }

    return res.json({
      totalUsers,
      totalMissions,
      avgScore,
      activePlayers,
      weeklyActivity,
    });
  } catch (err) {
    console.error("Stats fetch error:", err);
    return res.status(500).json({ error: "Failed to fetch platform stats." });
  }
});

module.exports = router;