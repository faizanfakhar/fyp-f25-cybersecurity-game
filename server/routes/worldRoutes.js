// ============================================================
// routes/worldRoutes.js — CyberCity world state, Attack Director
// and encounters (GAME_PLAN §9). The client sends choices and
// mini-game summaries; services/worldService.js judges them.
// ============================================================

const express = require("express");
const { z } = require("zod");
const { verifyToken } = require("../middleware/authMiddleware");
const { validateBody } = require("../middleware/validate");
const { asyncHandler } = require("../lib/asyncHandler");
const { LOCATION_IDS } = require("../content/scenarioSchema");
const shop = require("../services/shopService");
const world = require("../services/worldService");
const buddy = require("../services/buddyService");

const id = z.string().trim().min(1).max(60);

const nextSchema = z.object({ location: z.enum(LOCATION_IDS) });

// The Expo app's WebView sends X-Client-Platform: mobile; anything else is web.
// Stored on the encounter for the admin analytics' platform groups only.
const platformOf = (req) => (req.get("x-client-platform") === "mobile" ? "mobile" : "web");

// One body for D, T and I; the service checks it against the defence type.
const respondSchema = z
  .object({
    optionIds: z.array(id).min(1).max(6).optional(), // D
    nodeId: id.optional(), // T
    choiceId: id.optional(), // T
    flagged: z.array(id).max(8).optional(), // I
    decisionId: id.optional(), // I
    order: z.array(id).min(2).max(6).optional(), // F: the alerts in priority order
    stepId: id.optional(), // F: which alert this answer is for
    timeout: z.literal(true).optional(), // F: the timer ran out on the client
  })
  .strict();

const miniGameSchema = z
  .object({
    gameId: id,
    score: z.number().int().min(0),
    durationMs: z.number().int().min(0),
    events: z
      .array(z.object({ t: z.number().min(0), type: z.string().trim().min(1).max(40) }).strict())
      .max(2000)
      .default([]),
    picks: z.array(id).max(20).optional(), // Red-Flag Hunt: segments marked (scored on the server)
    pairs: z.array(z.object({ flaw: id, fix: id }).strict()).max(12).optional(), // Patch Rush: flaw → fix (scored on the server)
    stepId: id.optional(), // F: the final event's alert this game belongs to
  })
  .strict();

const worldRouter = express.Router();
worldRouter.get(
  "/state",
  verifyToken,
  asyncHandler(async (req, res) => res.json(await world.getWorldState(req.user.uid)))
);

worldRouter.get(
  "/results",
  verifyToken,
  asyncHandler(async (req, res) => res.json(await world.getResults(req.user.uid)))
);
worldRouter.post(
  "/new-game-plus",
  verifyToken,
  asyncHandler(async (req, res) => res.json(await world.startNewGamePlus(req.user.uid)))
);

const directorRouter = express.Router();
directorRouter.post(
  "/next",
  verifyToken,
  validateBody(nextSchema),
  asyncHandler(async (req, res) => res.json(await world.nextEncounter(req.user.uid, req.body.location, { platform: platformOf(req) })))
);

const encounterRouter = express.Router();
encounterRouter.post(
  "/:encounterId/begin",
  verifyToken,
  asyncHandler(async (req, res) => res.json(await world.beginEncounter(req.user.uid, req.params.encounterId)))
);
encounterRouter.post(
  "/:encounterId/respond",
  verifyToken,
  validateBody(respondSchema),
  asyncHandler(async (req, res) => res.json(await world.respond(req.user.uid, req.params.encounterId, req.body)))
);
encounterRouter.post(
  "/:encounterId/minigame",
  verifyToken,
  validateBody(miniGameSchema),
  asyncHandler(async (req, res) => res.json(await world.submitMiniGame(req.user.uid, req.params.encounterId, req.body)))
);

// One short tip for the debrief (after the verdict only; cached, fixed-tip fallback).
encounterRouter.get(
  "/:encounterId/tip",
  verifyToken,
  asyncHandler(async (req, res) => res.json(await buddy.debriefTip(req.user.uid, req.params.encounterId)))
);

// ── Upgrades shop (SecureBank counter) ───────────────────────
const shopRouter = express.Router();
shopRouter.get("/", verifyToken, asyncHandler(async (req, res) => res.json(await shop.getShop(req.user.uid))));
shopRouter.post(
  "/buy",
  verifyToken,
  validateBody(z.object({ upgradeId: id }).strict()),
  asyncHandler(async (req, res) => res.json(await shop.buy(req.user.uid, req.body.upgradeId)))
);

module.exports = { worldRouter, directorRouter, encounterRouter, shopRouter };
