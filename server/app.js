// ============================================================
// app.js — Express application (kept separate from the listener
// so it can be imported by tests and future tooling)
// ============================================================

require("dotenv").config();

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");

const userRoutes = require("./routes/userRoutes");
const adminRoutes = require("./routes/adminRoutes");
const adminScenarioRoutes = require("./routes/adminScenarioRoutes");
const adminAnalyticsRoutes = require("./routes/adminAnalyticsRoutes");
const attemptRoutes = require("./routes/attemptRoutes");
const chatRoutes = require("./routes/chatRoutes");
const contentRoutes = require("./routes/contentRoutes");
const missionRoutes = require("./routes/missionRoutes");
const leaderboardRoutes = require("./routes/leaderboardRoutes");
const { studyRouter, adminStudyRouter } = require("./routes/studyRoutes");
const badgeRoutes = require("./routes/badgeRoutes");
const { worldRouter, directorRouter, encounterRouter, shopRouter } = require("./routes/worldRoutes");
const { notFound, errorHandler } = require("./middleware/errorHandler");

const app = express();

const chatLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many chat messages. Please try again later." },
});

app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(helmet());
// CLIENT_URL may list several origins, comma-separated: the web app,
// plus the dev server as the Android emulator or a phone on the LAN sees
// it (the Expo app loads the game from there in a WebView).
const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:5173")
  .split(",")
  .map((o) => o.trim().replace(/\/$/, ""))
  .filter(Boolean);
app.use(
  cors({
    origin: allowedOrigins.length === 1 ? allowedOrigins[0] : allowedOrigins,
    credentials: true,
  })
);
app.use(express.json({ limit: "100kb" }));

app.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 300,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "Too many requests. Please try again later." },
  })
);

app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    service: "sentinel-api",
    timestamp: new Date().toISOString(),
  });
});

app.use("/api/users", userRoutes);
app.use("/api", userRoutes); // also exposes /api/me
app.use("/api/admin/analytics", adminAnalyticsRoutes);
app.use("/api/admin/study", adminStudyRouter);
app.use("/api/admin", adminRoutes);
app.use("/api/admin/scenarios", adminScenarioRoutes);
app.use("/api/missions", missionRoutes);
app.use("/api/badges", badgeRoutes);
app.use("/api/attempts", attemptRoutes);
app.use("/api/scenarios", contentRoutes);
app.use("/api/chat", chatLimiter, chatRoutes);
app.use("/api/world", worldRouter);
app.use("/api/director", directorRouter);
app.use("/api/encounters", encounterRouter);
app.use("/api/shop", shopRouter);
app.use("/api/leaderboard", leaderboardRoutes);
app.use("/api/study", studyRouter);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
