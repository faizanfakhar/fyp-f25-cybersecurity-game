// ============================================================
// routes/studyRoutes.js — the pre/post awareness study (Phase 10).
//
// Player (signed in):
//   GET  /api/study                 status and what comes next
//   POST /api/study/consent         { agree: boolean }
//   POST /api/study/withdraw
//   GET  /api/study/quiz/:phase     pre | post: shuffled, no answers
//   POST /api/study/quiz/:phase     { answers: { qid: optionId }, durationMs }
// Admin:
//   GET  /api/admin/study/summary   aggregates and the paired t-test
//   GET  /api/admin/study/export.csv anonymised rows
// ============================================================

const express = require("express");
const { z } = require("zod");
const { verifyToken, requireAdmin } = require("../middleware/authMiddleware");
const { validateBody } = require("../middleware/validate");
const { asyncHandler } = require("../lib/asyncHandler");
const study = require("../services/studyService");

const id = z.string().trim().min(1).max(20);
const consentSchema = z.object({ agree: z.boolean() }).strict();
const submitSchema = z
  .object({
    answers: z.record(id, id).refine((a) => Object.keys(a).length <= 30, "Too many answers."),
    durationMs: z.number().int().min(0).max(24 * 60 * 60 * 1000).default(0),
  })
  .strict();
const phaseOf = (req) => {
  const phase = req.params.phase;
  if (!study.PHASES.includes(phase)) throw Object.assign(new Error("Unknown phase."), { status: 400 });
  return phase;
};

const studyRouter = express.Router();
studyRouter.use(verifyToken);
studyRouter.get("/", asyncHandler(async (req, res) => res.json(await study.getStatus(req.user.uid))));
studyRouter.post(
  "/consent",
  validateBody(consentSchema),
  asyncHandler(async (req, res) => res.json(await study.giveConsent(req.user.uid, req.body.agree)))
);
studyRouter.post("/withdraw", asyncHandler(async (req, res) => res.json(await study.withdraw(req.user.uid))));
studyRouter.get("/quiz/:phase", asyncHandler(async (req, res) => res.json(await study.getQuiz(req.user.uid, phaseOf(req)))));
studyRouter.post(
  "/quiz/:phase",
  validateBody(submitSchema),
  asyncHandler(async (req, res) => res.json(await study.submitQuiz(req.user.uid, phaseOf(req), req.body)))
);

const adminStudyRouter = express.Router();
adminStudyRouter.use(verifyToken, requireAdmin);
adminStudyRouter.get("/summary", asyncHandler(async (req, res) => res.json({ ...study.buildSummary(await study.readAll()), generatedAt: new Date().toISOString() })));
adminStudyRouter.get(
  "/export.csv",
  asyncHandler(async (req, res) => {
    const csv = study.buildCsv(await study.readAll());
    res.set("Content-Type", "text/csv; charset=utf-8");
    res.set("Content-Disposition", `attachment; filename="cybercity-study-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.set("Cache-Control", "no-store");
    res.send(csv);
  })
);

module.exports = { studyRouter, adminStudyRouter };
