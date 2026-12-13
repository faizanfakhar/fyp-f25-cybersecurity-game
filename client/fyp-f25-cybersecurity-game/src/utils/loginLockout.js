// ============================================================
// utils/loginLockout.js — FR-02b: lock sign-in for 15 minutes
// after five consecutive failed attempts.
//
// Tracked per email in localStorage, so it protects the UI flow and
// stops accidental hammering. Firebase Auth additionally throttles
// repeated failures server-side (auth/too-many-requests).
// ============================================================

export const MAX_ATTEMPTS = 5;
export const LOCK_MS = 15 * 60 * 1000;
const KEY = "loginLockout.v1";

const read = (storage) => {
  try {
    return JSON.parse(storage.getItem(KEY)) || {};
  } catch {
    return {};
  }
};
const write = (storage, data) => {
  try {
    storage.setItem(KEY, JSON.stringify(data));
  } catch {
    // Storage unavailable (private mode): lockout simply is not persisted.
  }
};
const norm = (email) => String(email || "").trim().toLowerCase();

// Milliseconds of lock remaining for this email (0 = not locked).
export const lockRemaining = (email, now = Date.now(), storage = localStorage) => {
  const entry = read(storage)[norm(email)];
  if (!entry?.lockedUntil) return 0;
  return Math.max(0, entry.lockedUntil - now);
};

// Record a failed attempt. Returns { locked, remainingAttempts, lockedUntil }.
export const recordFailure = (email, now = Date.now(), storage = localStorage) => {
  const data = read(storage);
  const key = norm(email);
  let entry = data[key] || { count: 0, lockedUntil: 0 };

  // A lock that has expired starts a fresh count.
  if (entry.lockedUntil && entry.lockedUntil <= now) entry = { count: 0, lockedUntil: 0 };

  entry.count += 1;
  if (entry.count >= MAX_ATTEMPTS) entry.lockedUntil = now + LOCK_MS;
  data[key] = entry;
  write(storage, data);

  return {
    locked: entry.lockedUntil > now,
    remainingAttempts: Math.max(0, MAX_ATTEMPTS - entry.count),
    lockedUntil: entry.lockedUntil,
  };
};

export const clearFailures = (email, storage = localStorage) => {
  const data = read(storage);
  delete data[norm(email)];
  write(storage, data);
};

export const formatLockMessage = (ms) => {
  const minutes = Math.max(1, Math.ceil(ms / 60000));
  return `Too many failed attempts. This account is locked for ${minutes} more minute${minutes === 1 ? "" : "s"}.`;
};
