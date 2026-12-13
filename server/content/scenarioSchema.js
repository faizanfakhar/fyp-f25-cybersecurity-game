// ============================================================
// content/scenarioSchema.js — Shared AI scenario contract
//
// The same shape is used by the FastAPI service and the Express
// admin pipeline. Answer-key fields never leave the server before
// a player submits a choice.
// ============================================================

const { z } = require("zod");

const MODULES = ["banking", "corporate", "healthcare", "general"];
const ATTACK_TYPES = ["phishing", "ransomware", "socialEngineering", "insider", "scam"];
const STATUSES = ["draft", "published", "rejected"];

const choiceSchema = z.object({
  id: z.string().trim().min(1).max(40).regex(/^[a-zA-Z0-9_-]+$/),
  text: z.string().trim().min(1).max(300),
});

const scenarioInputSchema = z
  .object({
    title: z.string().trim().min(5).max(150),
    description: z.string().trim().min(20).max(2000),
    module: z.enum(MODULES),
    attackType: z.enum(ATTACK_TYPES),
    difficulty: z.number().int().min(1).max(5),
    choices: z.array(choiceSchema).min(2).max(6),
    correctOptionId: z.string().trim().min(1).max(40),
    explanation: z.string().trim().min(10).max(1200),
    clues: z.array(z.string().trim().min(1).max(300)).max(8).default([]),
  })
  .superRefine((value, ctx) => {
    const ids = value.choices.map((choice) => choice.id);
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({
        code: "custom",
        path: ["choices"],
        message: "Choice ids must be unique.",
      });
    }
    if (!ids.includes(value.correctOptionId)) {
      ctx.addIssue({
        code: "custom",
        path: ["correctOptionId"],
        message: "correctOptionId must reference one of the choices.",
      });
    }
  });

const generationRequestSchema = z.object({
  module: z.enum(MODULES),
  difficulty: z.number().int().min(1).max(5).default(2),
  attackType: z.enum(ATTACK_TYPES).optional(),
  count: z.number().int().min(1).max(3).default(1),
  notes: z.string().trim().max(500).optional(),
  performance: z
    .object({
      missionsCompleted: z.number().int().min(0).default(0),
      averageScore: z.number().int().min(0).default(0),
      recentAccuracy: z.number().min(0).max(100).nullable().optional(),
    })
    .optional()
    .default({}),
});

const statusUpdateSchema = z.object({
  status: z.enum(STATUSES),
});

const toScenarioDocument = (input, meta = {}) => ({
  title: input.title,
  description: input.description,
  module: input.module,
  attackType: input.attackType,
  difficulty: input.difficulty,
  content: {
    choices: input.choices,
    correctOptionId: input.correctOptionId,
    explanation: input.explanation,
    clues: input.clues,
  },
  status: meta.status || "draft",
  source: meta.source || "manual",
  aiModel: meta.aiModel || null,
  fallback: Boolean(meta.fallback),
  generatedAt: meta.generatedAt || null,
  createdBy: meta.createdBy || null,
  updatedBy: meta.updatedBy || null,
  reviewedBy: null,
  reviewedAt: null,
});

// Player-safe projection: no correct answer, explanation, or clues.
const toPublicScenario = (id, data) => ({
  id,
  title: data.title,
  description: data.description,
  module: data.module,
  attackType: data.attackType,
  difficulty: data.difficulty,
  choices: data.content?.choices || [],
  status: data.status,
});

const toAdminScenario = (id, data) => ({
  id,
  ...toScenarioDocument(
    {
      title: data.title,
      description: data.description,
      module: data.module,
      attackType: data.attackType,
      difficulty: data.difficulty,
      choices: data.content?.choices || [],
      correctOptionId: data.content?.correctOptionId || "",
      explanation: data.content?.explanation || "",
      clues: data.content?.clues || [],
    },
    {
      status: data.status,
      source: data.source,
      aiModel: data.aiModel,
      fallback: data.fallback,
      generatedAt: data.generatedAt,
      createdBy: data.createdBy,
      updatedBy: data.updatedBy,
    }
  ),
  reviewedBy: data.reviewedBy || null,
  reviewedAt: data.reviewedAt || null,
  createdAt: data.createdAt || null,
  updatedAt: data.updatedAt || null,
});

module.exports = {
  ATTACK_TYPES,
  MODULES,
  STATUSES,
  generationRequestSchema,
  scenarioInputSchema,
  statusUpdateSchema,
  toAdminScenario,
  toPublicScenario,
  toScenarioDocument,
};
