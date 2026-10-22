// ============================================================
// services/attemptService.js — Server-authoritative mission attempts
//
// The client sends only choices. Correct answers, scoring, and all
// domain writes happen here with the Firebase Admin SDK.
// ============================================================

const { FieldValue, Timestamp } = require("firebase-admin/firestore");
const { db } = require("./firebaseAdmin");
const { getMission, getMissionSummary } = require("../content/missions");
const { calculateLevel, responseKey, scoreResponses } = require("./scoring");

const httpError = (status, message, details) => {
  const error = new Error(message);
  error.status = status;
  if (details) error.details = details;
  return error;
};

const toTimeMs = (value) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.min(Math.round(parsed), 60 * 60 * 1000);
};

const startAttempt = async (uid, missionId) => {
  const mission = getMission(missionId);
  if (!mission) throw httpError(404, "Mission not found.");

  const ref = db.collection("attempts").doc();
  const now = Timestamp.now();

  await ref.set({
    uid,
    missionId: mission.id,
    status: "in_progress",
    score: 0,
    maxScore: mission.items.length * mission.pointsPerItem,
    responses: {},
    startedAt: now,
    updatedAt: now,
  });

  return {
    attemptId: ref.id,
    mission: getMissionSummary(mission),
  };
};

const submitResponse = async (uid, attemptId, { itemId, optionId, timeMs }) => {
  const attemptRef = db.collection("attempts").doc(attemptId);

  return db.runTransaction(async (tx) => {
    const snapshot = await tx.get(attemptRef);
    if (!snapshot.exists) throw httpError(404, "Attempt not found.");

    const attempt = snapshot.data();
    if (attempt.uid !== uid) throw httpError(403, "This attempt belongs to another user.");
    if (attempt.status !== "in_progress") {
      throw httpError(409, "This attempt is no longer accepting answers.");
    }

    const mission = getMission(attempt.missionId);
    if (!mission) throw httpError(404, "Mission not found.");

    const item = mission.items.find((entry) => String(entry.id) === String(itemId));
    if (!item) throw httpError(404, "Scenario item not found.");

    const key = responseKey(item.id);
    const existing = attempt.responses?.[key];
    if (existing) {
      return {
        ...existing,
        clues: item.clues || [],
        alreadyAnswered: true,
        score: attempt.score,
        answeredCount: Object.keys(attempt.responses || {}).length,
        totalItems: mission.items.length,
      };
    }

    const correct = optionId === item.correctOptionId;
    const pointsEarned = correct ? mission.pointsPerItem : 0;
    const response = {
      itemId: item.id,
      optionId,
      correct,
      pointsEarned,
      timeMs: toTimeMs(timeMs),
      answeredAt: Timestamp.now(),
    };

    const nextScore = (attempt.score || 0) + pointsEarned;
    tx.update(attemptRef, {
      [`responses.${key}`]: response,
      score: nextScore,
      updatedAt: Timestamp.now(),
    });

    return {
      ...response,
      correctOptionId: item.correctOptionId,
      clues: item.clues || [],
      alreadyAnswered: false,
      score: nextScore,
      answeredCount: Object.keys(attempt.responses || {}).length + 1,
      totalItems: mission.items.length,
    };
  });
};

const submitAttempt = async (uid, attemptId) => {
  const attemptRef = db.collection("attempts").doc(attemptId);

  return db.runTransaction(async (tx) => {
    const attemptSnap = await tx.get(attemptRef);
    if (!attemptSnap.exists) throw httpError(404, "Attempt not found.");

    const attempt = attemptSnap.data();
    if (attempt.uid !== uid) throw httpError(403, "This attempt belongs to another user.");

    const mission = getMission(attempt.missionId);
    if (!mission) throw httpError(404, "Mission not found.");

    if (attempt.status === "completed" && attempt.result) {
      return { ...attempt.result, alreadyCompleted: true };
    }
    if (attempt.status !== "in_progress") {
      throw httpError(409, "This attempt cannot be submitted.");
    }

    const scoring = scoreResponses(mission, attempt.responses);
    if (scoring.answeredCount < scoring.totalItems) {
      throw httpError(400, "Answer every scenario before submitting the mission.", {
        answeredCount: scoring.answeredCount,
        totalItems: scoring.totalItems,
      });
    }

    const userRef = db.collection("users").doc(uid);
    const userSnap = await tx.get(userRef);
    if (!userSnap.exists) throw httpError(404, "User profile not found.");

    const user = userSnap.data();
    const completedIds = Array.isArray(user.completedMissionIds) ? user.completedMissionIds : [];
    const alreadyCompleted = completedIds.includes(mission.id);
    const pointsEarned = alreadyCompleted ? 0 : scoring.score;
    const totalScore = (user.totalScore || 0) + pointsEarned;
    const missionsCompleted = (user.missionsCompleted || 0) + (alreadyCompleted ? 0 : 1);
    const level = calculateLevel(totalScore);
    const now = Timestamp.now();

    const result = {
      attemptId,
      missionId: mission.id,
      score: scoring.score,
      maxScore: scoring.maxScore,
      percentage: scoring.percentage,
      pointsEarned,
      alreadyCompleted,
      leveledUp: level > (user.level || 1),
      totalScore,
      level,
      missionsCompleted,
    };

    tx.update(attemptRef, {
      status: "completed",
      score: scoring.score,
      maxScore: scoring.maxScore,
      result,
      completedAt: now,
      updatedAt: now,
    });

    const userUpdate = {
      totalScore,
      missionsCompleted,
      level,
      lastActiveAt: now,
    };
    if (!alreadyCompleted) {
      userUpdate.completedMissionIds = FieldValue.arrayUnion(mission.id);
    }
    tx.update(userRef, userUpdate);

    return result;
  });
};

module.exports = { startAttempt, submitResponse, submitAttempt };
