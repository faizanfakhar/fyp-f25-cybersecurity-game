// ============================================================
// services/attemptService.js — Server-authoritative mission attempts
//
// The client sends only choices. Correct answers, timing, scoring,
// unlock rules and all domain writes happen here via the Admin SDK.
// ============================================================

const { FieldValue, Timestamp } = require("firebase-admin/firestore");
const { db } = require("./firebaseAdmin");
const {
  MISSION_LIST,
  getMission,
  getMissionSummary,
  getPlayableMission,
  maxItemPoints,
} = require("../content/missions");
const { evaluateBadges, toBadgeSummary } = require("../content/badges");
const {
  calculateLevel,
  isPassed,
  isUnlocked,
  passedSet,
  pointsForAttempt,
  responseKey,
  scoreResponses,
  speedBonus,
} = require("./scoring");

const httpError = (status, message, details) => {
  const error = new Error(message);
  error.status = status;
  if (details) error.details = details;
  return error;
};

const clampClientTime = (value) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.min(Math.round(parsed), 60 * 60 * 1000);
};

// What the player may see about an answered item (reveals the key).
const feedbackFor = (item, response) => ({
  itemId: item.id,
  optionId: response.optionId,
  correct: response.correct,
  pointsEarned: response.pointsEarned,
  bonus: response.bonus || 0,
  correctOptionId: item.correctOptionId,
  clues: item.clues || [],
  explanation: item.explanation || "",
});

// ─── Mission catalogue for the logged-in player ───────────────
const listMissionsForUser = async (uid) => {
  const snap = await db.collection("users").doc(uid).get();
  if (!snap.exists) throw httpError(404, "User profile not found.");
  const user = snap.data();
  const passed = passedSet(user);

  return MISSION_LIST.map((mission) => {
    const unlocked = isUnlocked(mission, user);
    const missing = (mission.unlockAfter || []).filter((id) => !passed.has(id));
    return {
      ...getMissionSummary(mission),
      status: passed.has(mission.id) ? "passed" : unlocked ? "unlocked" : "locked",
      bestScore: typeof user.missionBest?.[mission.id] === "number" ? user.missionBest[mission.id] : null,
      lockedBy: unlocked ? [] : missing,
    };
  });
};

// ─── One mission, for the briefing screen ─────────────────────
const getMissionForUser = async (uid, missionId) => {
  const mission = getMission(missionId);
  if (!mission) throw httpError(404, "Mission not found.");

  const snap = await db.collection("users").doc(uid).get();
  if (!snap.exists) throw httpError(404, "User profile not found.");
  const user = snap.data();
  if (!isUnlocked(mission, user)) {
    throw httpError(403, "Complete the previous mission to unlock this one.", {
      unlockAfter: mission.unlockAfter,
    });
  }
  return {
    mission: getPlayableMission(mission),
    bestScore: typeof user.missionBest?.[mission.id] === "number" ? user.missionBest[mission.id] : null,
  };
};

// ─── Start (or resume) an attempt ─────────────────────────────
const startAttempt = async (uid, missionId) => {
  const mission = getMission(missionId);
  if (!mission) throw httpError(404, "Mission not found.");

  const userSnap = await db.collection("users").doc(uid).get();
  if (!userSnap.exists) throw httpError(404, "User profile not found.");
  if (!isUnlocked(mission, userSnap.data())) {
    throw httpError(403, "Complete the previous mission to unlock this one.", {
      unlockAfter: mission.unlockAfter,
    });
  }

  // Resume an unfinished attempt so a refresh or crash never loses progress.
  const open = await db
    .collection("attempts")
    .where("uid", "==", uid)
    .where("missionId", "==", mission.id)
    .where("status", "==", "in_progress")
    .limit(1)
    .get();

  if (!open.empty) {
    const doc = open.docs[0];
    const attempt = doc.data();
    const answered = mission.items
      .filter((item) => attempt.responses?.[responseKey(item.id)])
      .map((item) => feedbackFor(item, attempt.responses[responseKey(item.id)]));
    return {
      attemptId: doc.id,
      resumed: true,
      score: attempt.score || 0,
      answered,
      mission: getPlayableMission(mission),
    };
  }

  const ref = db.collection("attempts").doc();
  const now = Timestamp.now();
  await ref.set({
    uid,
    missionId: mission.id,
    status: "in_progress",
    score: 0,
    maxScore: mission.items.length * maxItemPoints(mission),
    responses: {},
    startedAt: now,
    updatedAt: now,
  });

  return {
    attemptId: ref.id,
    resumed: false,
    score: 0,
    answered: [],
    mission: getPlayableMission(mission),
  };
};

// ─── Answer one item ──────────────────────────────────────────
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
    if (!mission.options.some((option) => option.id === optionId)) {
      throw httpError(400, "That is not a valid option for this mission.");
    }

    const key = responseKey(item.id);
    const answeredCount = Object.keys(attempt.responses || {}).length;
    const existing = attempt.responses?.[key];
    if (existing) {
      return {
        ...feedbackFor(item, existing),
        alreadyAnswered: true,
        score: attempt.score,
        answeredCount,
        totalItems: mission.items.length,
      };
    }

    // Server-measured time: since the previous answer, or since the attempt started.
    const now = Timestamp.now();
    const previous = Object.values(attempt.responses || {})
      .map((entry) => entry.answeredAt?.toMillis?.() || 0)
      .reduce((latest, value) => Math.max(latest, value), 0);
    const since = previous || attempt.startedAt?.toMillis?.() || now.toMillis();
    const serverElapsedMs = Math.max(0, now.toMillis() - since);

    const correct = optionId === item.correctOptionId;
    const bonus = correct ? speedBonus(serverElapsedMs, mission.speedBonusMax) : 0;
    const pointsEarned = correct ? mission.pointsPerItem + bonus : 0;
    const response = {
      itemId: item.id,
      optionId,
      correct,
      bonus,
      pointsEarned,
      timeMs: serverElapsedMs,
      clientTimeMs: clampClientTime(timeMs),
      answeredAt: now,
    };

    const nextScore = (attempt.score || 0) + pointsEarned;
    tx.update(attemptRef, {
      [`responses.${key}`]: response,
      score: nextScore,
      updatedAt: now,
    });

    return {
      ...feedbackFor(item, response),
      alreadyAnswered: false,
      score: nextScore,
      answeredCount: answeredCount + 1,
      totalItems: mission.items.length,
    };
  });
};

// ─── Finish the mission ───────────────────────────────────────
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
    const passed = isPassed(mission, scoring.percentage);
    const wasPassed = passedSet(user).has(mission.id);
    const pointsEarned = pointsForAttempt(user, mission.id, scoring.score);
    const previousBest = user.missionBest?.[mission.id];
    const newBest = typeof previousBest === "number" ? Math.max(previousBest, scoring.score) : scoring.score;

    const totalScore = (user.totalScore || 0) + pointsEarned;
    const newlyPassed = passed && !wasPassed;
    const missionsCompleted = (user.missionsCompleted || 0) + (newlyPassed ? 1 : 0);
    const level = calculateLevel(totalScore);
    const nextMission = MISSION_LIST.find(
      (entry) => (entry.unlockAfter || []).includes(mission.id) && !passedSet(user).has(entry.id)
    );
    const now = Timestamp.now();

    // Badges are judged on the player's state as it will be after this attempt.
    const projectedUser = {
      ...user,
      totalScore,
      completedMissionIds: newlyPassed
        ? [...passedSet(user), mission.id]
        : [...passedSet(user)],
    };
    const held = new Set(Array.isArray(user.badgeIds) ? user.badgeIds : []);
    const newBadgeIds = evaluateBadges({
      user: projectedUser,
      mission,
      result: { percentage: scoring.percentage, bonusPoints: scoring.bonusPoints, passed },
      wasPassed,
      hadFailedBefore: typeof previousBest === "number" && !wasPassed,
    }).filter((id) => !held.has(id));

    const result = {
      attemptId,
      missionId: mission.id,
      score: scoring.score,
      bonusPoints: scoring.bonusPoints,
      maxScore: scoring.maxScore,
      correctCount: scoring.correctCount,
      totalItems: scoring.totalItems,
      percentage: scoring.percentage,
      passPercent: mission.passPercent,
      passed,
      newlyPassed,
      pointsEarned,
      alreadyCompleted: wasPassed,
      leveledUp: level > (user.level || 1),
      totalScore,
      level,
      missionsCompleted,
      unlockedMissionId: newlyPassed && nextMission ? nextMission.id : null,
      newBadges: newBadgeIds.map(toBadgeSummary).filter(Boolean),
    };

    tx.update(attemptRef, {
      status: "completed",
      score: scoring.score,
      maxScore: scoring.maxScore,
      passed,
      result,
      completedAt: now,
      updatedAt: now,
    });

    const userUpdate = {
      totalScore,
      missionsCompleted,
      level,
      lastActiveAt: now,
      [`missionBest.${mission.id}`]: newBest,
    };
    if (newlyPassed) userUpdate.completedMissionIds = FieldValue.arrayUnion(mission.id);
    if (newBadgeIds.length > 0) {
      userUpdate.badgeIds = FieldValue.arrayUnion(...newBadgeIds);
      newBadgeIds.forEach((id) => { userUpdate[`badgeEarnedAt.${id}`] = now; });
    }
    tx.update(userRef, userUpdate);

    return result;
  });
};

// ── GET /api/attempts/history ────────────────────────────────
/**
 * The player's finished mission attempts, newest first, including
 * retired missions (phishing, banking, tutorial) so their history stays
 * on the profile after the missions moved into CyberCity.
 */
const toMillis = (t) => (t?.toMillis ? t.toMillis() : 0);
const listAttemptHistory = async (uid, limit = 30) => {
  const snap = await db.collection("attempts").where("uid", "==", uid).get();
  return snap.docs
    .map((doc) => ({ id: doc.id, ...doc.data() }))
    .filter((a) => a.status === "completed")
    .sort((a, b) => toMillis(b.completedAt) - toMillis(a.completedAt))
    .slice(0, limit)
    .map((a) => {
      const mission = getMission(a.missionId);
      return {
        id: a.id,
        missionId: a.missionId,
        title: mission?.title ?? a.missionId,
        icon: mission?.icon ?? "📄",
        retired: Boolean(mission?.retired),
        score: a.score ?? 0,
        maxScore: a.maxScore ?? null,
        percentage: a.result?.percentage ?? null,
        passed: Boolean(a.passed),
        completedAt: toMillis(a.completedAt) || null,
      };
    });
};

module.exports = {
  listAttemptHistory, getMissionForUser, listMissionsForUser, startAttempt, submitResponse, submitAttempt };
