// ============================================================
// services/adminUserService.js — Suspend / reactivate / delete users
//
// Every action is written to `adminAuditLogs` with the acting admin
// and a timestamp (FR-10c). Suspension disables the Firebase Auth
// account and revokes its refresh tokens so the API rejects it at once.
// ============================================================

const { Timestamp } = require("firebase-admin/firestore");
const { db, auth } = require("./firebaseAdmin");

const httpError = (status, message) => {
  const error = new Error(message);
  error.status = status;
  return error;
};

const loadTarget = async (adminUid, targetUid) => {
  if (adminUid === targetUid) throw httpError(400, "You cannot change your own account.");

  const snap = await db.collection("users").doc(targetUid).get();
  if (!snap.exists) throw httpError(404, "User not found.");
  const target = snap.data();

  let hasAdminClaim = false;
  try {
    hasAdminClaim = (await auth.getUser(targetUid)).customClaims?.admin === true;
  } catch {
    // Auth record already gone — fall through to the Firestore role check.
  }
  if (target.role === "admin" || hasAdminClaim) {
    throw httpError(403, "Administrator accounts cannot be suspended or deleted here.");
  }
  return target;
};

const audit = (adminUid, action, targetUid, target, extra = {}) =>
  db.collection("adminAuditLogs").doc().set({
    action,
    adminUid,
    targetUid,
    targetEmail: target.email || null,
    createdAt: Timestamp.now(),
    ...extra,
  });

const setUserActive = async (adminUid, targetUid, active, reason = "") => {
  const target = await loadTarget(adminUid, targetUid);
  const now = Timestamp.now();

  await auth.updateUser(targetUid, { disabled: !active });
  if (!active) await auth.revokeRefreshTokens(targetUid);

  await db.collection("users").doc(targetUid).update(
    active
      ? { isActive: true, suspendedAt: null, suspendedBy: null, suspendReason: null, updatedAt: now }
      : { isActive: false, suspendedAt: now, suspendedBy: adminUid, suspendReason: reason || null, updatedAt: now }
  );
  await audit(adminUid, active ? "user.reactivate" : "user.suspend", targetUid, target, reason ? { reason } : {});

  return { uid: targetUid, isActive: active };
};

const deleteUser = async (adminUid, targetUid) => {
  const target = await loadTarget(adminUid, targetUid);

  try {
    await auth.deleteUser(targetUid);
  } catch (error) {
    if (error.code !== "auth/user-not-found") throw error;
  }
  await db.collection("users").doc(targetUid).delete();
  await audit(adminUid, "user.delete", targetUid, target);

  return { uid: targetUid, deleted: true };
};

const listAuditLogs = async (limit = 50) => {
  const snapshot = await db.collection("adminAuditLogs").orderBy("createdAt", "desc").limit(limit).get();
  return snapshot.docs.map((doc) => {
    const data = doc.data();
    return { id: doc.id, ...data, createdAt: data.createdAt?.toDate?.()?.toISOString() || null };
  });
};

module.exports = { deleteUser, listAuditLogs, setUserActive };
