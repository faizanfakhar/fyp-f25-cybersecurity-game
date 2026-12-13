// ============================================================
// services/scenarioService.js — AI scenario content lifecycle
//
// Draft -> published/rejected. Answer keys stay in Firestore and
// are only returned to admins; players receive a safe projection.
// ============================================================

const { Timestamp } = require("firebase-admin/firestore");
const { db } = require("./firebaseAdmin");
const aiClient = require("./aiClient");
const {
  generationRequestSchema,
  scenarioInputSchema,
  statusUpdateSchema,
  toAdminScenario,
  toPublicScenario,
  toScenarioDocument,
} = require("../content/scenarioSchema");

const COLLECTION = "scenarios";

const httpError = (status, message, details) => {
  const error = new Error(message);
  error.status = status;
  if (details) error.details = details;
  return error;
};

const zodDetails = (result) =>
  result.error.issues.map((issue) => ({
    path: issue.path.join("."),
    message: issue.message,
  }));

const parseScenario = (input) => {
  const result = scenarioInputSchema.safeParse(input);
  if (!result.success) {
    throw httpError(400, "Invalid scenario.", zodDetails(result));
  }
  return result.data;
};

const toIso = (value) => {
  if (!value) return null;
  if (typeof value.toDate === "function") return value.toDate().toISOString();
  return value;
};

const serializeAdmin = (scenario) => ({
  ...scenario,
  generatedAt: toIso(scenario.generatedAt),
  reviewedAt: toIso(scenario.reviewedAt),
  createdAt: toIso(scenario.createdAt),
  updatedAt: toIso(scenario.updatedAt),
});

const getData = (snapshot) => {
  if (!snapshot.exists) throw httpError(404, "Scenario not found.");
  return snapshot.data();
};

const listAdminScenarios = async ({ status, module } = {}) => {
  const snapshot = await db.collection(COLLECTION).limit(200).get();
  return snapshot.docs
    .map((doc) => toAdminScenario(doc.id, doc.data()))
    .filter((scenario) => !status || scenario.status === status)
    .filter((scenario) => !module || scenario.module === module)
    .sort((a, b) => {
      const aTime = a.createdAt?.toDate?.()?.getTime?.() || 0;
      const bTime = b.createdAt?.toDate?.()?.getTime?.() || 0;
      return bTime - aTime;
    })
    .map(serializeAdmin);
};

const listPublishedScenarios = async ({ module } = {}) => {
  const snapshot = await db
    .collection(COLLECTION)
    .where("status", "==", "published")
    .limit(100)
    .get();

  return snapshot.docs
    .map((doc) => toPublicScenario(doc.id, doc.data()))
    .filter((scenario) => !module || scenario.module === module)
    .sort((a, b) => a.title.localeCompare(b.title));
};

const getAdminScenario = async (scenarioId) => {
  const snapshot = await db.collection(COLLECTION).doc(scenarioId).get();
  return serializeAdmin(toAdminScenario(scenarioId, getData(snapshot)));
};

const getPublishedScenario = async (scenarioId) => {
  const snapshot = await db.collection(COLLECTION).doc(scenarioId).get();
  if (!snapshot.exists) throw httpError(404, "Scenario not found.");
  const data = snapshot.data();
  if (data.status !== "published") throw httpError(404, "Scenario not found.");
  return toPublicScenario(scenarioId, data);
};

const createScenario = async (input, uid) => {
  const scenario = parseScenario(input);
  const now = Timestamp.now();
  const document = {
    ...toScenarioDocument(scenario, {
      source: "manual",
      createdBy: uid,
      updatedBy: uid,
    }),
    createdAt: now,
    updatedAt: now,
  };

  const ref = await db.collection(COLLECTION).add(document);
  return serializeAdmin(toAdminScenario(ref.id, document));
};

const updateScenario = async (scenarioId, input, uid) => {
  const scenario = parseScenario(input);
  const ref = db.collection(COLLECTION).doc(scenarioId);
  const snapshot = await ref.get();
  const existing = getData(snapshot);
  const now = Timestamp.now();

  const document = {
    ...toScenarioDocument(scenario, {
      status: existing.status || "draft",
      source: existing.source || "manual",
      aiModel: existing.aiModel || null,
      fallback: existing.fallback || false,
      generatedAt: existing.generatedAt || null,
      createdBy: existing.createdBy || null,
      updatedBy: uid,
    }),
    reviewedBy: existing.reviewedBy || null,
    reviewedAt: existing.reviewedAt || null,
    createdAt: existing.createdAt || now,
    updatedAt: now,
  };

  await ref.set(document);
  return serializeAdmin(toAdminScenario(ref.id, document));
};

const updateScenarioStatus = async (scenarioId, input, uid) => {
  const parsed = statusUpdateSchema.safeParse(input);
  if (!parsed.success) {
    throw httpError(400, "Invalid scenario status.", zodDetails(parsed));
  }

  const ref = db.collection(COLLECTION).doc(scenarioId);
  const snapshot = await ref.get();
  const existing = getData(snapshot);

  if (parsed.data.status === "published") {
    parseScenario({
      title: existing.title,
      description: existing.description,
      module: existing.module,
      attackType: existing.attackType,
      difficulty: existing.difficulty,
      choices: existing.content?.choices || [],
      correctOptionId: existing.content?.correctOptionId,
      explanation: existing.content?.explanation,
      clues: existing.content?.clues || [],
    });
  }

  const now = Timestamp.now();
  const update = {
    status: parsed.data.status,
    updatedAt: now,
    updatedBy: uid,
  };
  if (parsed.data.status === "published" || parsed.data.status === "rejected") {
    update.reviewedBy = uid;
    update.reviewedAt = now;
  }

  await ref.update(update);
  return serializeAdmin(
    toAdminScenario(ref.id, { ...existing, ...update })
  );
};

const deleteScenario = async (scenarioId) => {
  const ref = db.collection(COLLECTION).doc(scenarioId);
  const snapshot = await ref.get();
  getData(snapshot);
  await ref.delete();
  return { id: scenarioId, deleted: true };
};

const generateScenarioDrafts = async (input, uid) => {
  const parsed = generationRequestSchema.safeParse(input);
  if (!parsed.success) {
    throw httpError(400, "Invalid generation request.", zodDetails(parsed));
  }

  const existing = await db.collection(COLLECTION).limit(100).get();
  const avoidTitles = existing.docs
    .map((doc) => doc.data().title)
    .filter(Boolean)
    .slice(0, 20);

  const result = await aiClient.generateScenarios({
    ...parsed.data,
    avoidTitles,
  });

  if (!Array.isArray(result.scenarios) || result.scenarios.length === 0) {
    throw httpError(502, "The AI service did not return any scenarios.");
  }

  const now = Timestamp.now();
  const batch = db.batch();
  const created = [];

  for (const raw of result.scenarios) {
    const validation = scenarioInputSchema.safeParse(raw);
    if (!validation.success) {
      throw httpError(502, "The AI service returned an invalid scenario.", zodDetails(validation));
    }

    const document = {
      ...toScenarioDocument(validation.data, {
        source: "ai",
        aiModel: result.model || "unknown",
        fallback: Boolean(result.fallback),
        generatedAt: now,
        createdBy: uid,
        updatedBy: uid,
      }),
      createdAt: now,
      updatedAt: now,
    };

    const ref = db.collection(COLLECTION).doc();
    batch.set(ref, document);
    created.push(serializeAdmin(toAdminScenario(ref.id, document)));
  }

  await batch.commit();

  return {
    scenarios: created,
    model: result.model || "unknown",
    fallback: Boolean(result.fallback),
    latencyMs: result.latencyMs || 0,
  };
};

module.exports = {
  createScenario,
  deleteScenario,
  generateScenarioDrafts,
  getAdminScenario,
  getPublishedScenario,
  listAdminScenarios,
  listPublishedScenarios,
  updateScenario,
  updateScenarioStatus,
};
