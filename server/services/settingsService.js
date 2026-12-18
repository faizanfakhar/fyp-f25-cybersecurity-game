// ============================================================
// services/settingsService.js — player preferences saved on the
// profile (Phase 10), so they follow the player between devices.
// Not scored: the player owns them, but they still go through the
// API (and this schema) instead of a client write to users/{uid}.
// ============================================================

const { z } = require("zod");
const { db } = require("./firebaseAdmin");

const ACTIONS = ["forward", "back", "left", "right", "run", "jump", "interact", "phone"];
const keyCode = z.string().regex(/^[A-Za-z0-9]{2,20}$/, "A KeyboardEvent.code such as KeyW.");

const settingsSchema = z
  .object({
    quality: z.enum(["auto", "low", "medium", "high", "phone"]),
    mouseSensitivity: z.number().min(0.2).max(3),
    invertY: z.boolean(),
    volume: z.number().min(0).max(1),
    musicVolume: z.number().min(0).max(1),
    sfxVolume: z.number().min(0).max(1),
    subtitles: z.boolean(),
    colourSafe: z.boolean(),
    reducedMotion: z.boolean(),
    textSize: z.enum(["normal", "large", "xlarge"]),
    keys: z.object(Object.fromEntries(ACTIONS.map((a) => [a, keyCode]))).strict(),
  })
  .partial()
  .strict()
  .refine((s) => !s.keys || new Set(Object.values(s.keys)).size === Object.keys(s.keys).length, {
    message: "Two actions cannot share a key.",
  });

const getSettings = async (uid) => {
  const snap = await db.collection("users").doc(uid).get();
  if (!snap.exists) throw Object.assign(new Error("User not found."), { status: 404 });
  return snap.data().settings || null;
};

/** Merge validated settings into the profile; returns the stored result. */
const saveSettings = async (uid, settings) => {
  const ref = db.collection("users").doc(uid);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw Object.assign(new Error("User not found."), { status: 404 });
    const merged = { ...(snap.data().settings || {}), ...settings };
    tx.update(ref, { settings: merged });
    return merged;
  });
};

module.exports = { ACTIONS, settingsSchema, getSettings, saveSettings };
