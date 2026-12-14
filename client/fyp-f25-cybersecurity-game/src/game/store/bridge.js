// ============================================================
// bridge.js — the only way Phaser code touches the stores.
// Scenes call these helpers instead of importing stores, so the
// coupling stays in one file and per-frame writes are throttled.
// ============================================================

import { usePlayerStore } from "./playerStore";
import { useSettingsStore } from "./settingsStore";
import { useSessionStore, SESSION_STATUS } from "./sessionStore";
import { useWorldStore } from "./worldStore";
import { usePhoneStore } from "./phoneStore";
import { useEncounterStore } from "./encounterStore";

/** True when the player may move and look around. */
export function isInputActive() {
  return useSessionStore.getState().status === SESSION_STATUS.PLAYING;
}

export function getSessionStatus() {
  return useSessionStore.getState().status;
}

export function setSessionStatus(status) {
  useSessionStore.getState().setStatus(status);
}

export function setLoadProgress(p) {
  useSessionStore.getState().setLoadProgress(p);
}

export function setPointerLocked(locked) {
  useSessionStore.getState().setPointerLocked(locked);
}

export function failSession(message) {
  useSessionStore.getState().fail(message);
}

export function getSettings() {
  const { quality, mouseSensitivity, invertY, volume } = useSettingsStore.getState();
  return { quality, mouseSensitivity, invertY, volume };
}

export function subscribeSettings(listener) {
  return useSettingsStore.subscribe(listener);
}

export function setPlayerLocation(location) {
  usePlayerStore.getState().setLocation(location);
}

/**
 * Throttled position writer: React subscribers re-render at most
 * `hz` times a second, however fast the game loop runs.
 */
export function createPositionWriter(hz = 5, now = () => performance.now()) {
  const interval = 1000 / hz;
  let last = -Infinity;
  return function writePosition(pos, force = false) {
    const t = now();
    if (!force && t - last < interval) return false;
    last = t;
    usePlayerStore.getState().setPosition({
      x: Math.round(pos.x * 100) / 100,
      y: Math.round(pos.y * 100) / 100,
      z: Math.round(pos.z * 100) / 100,
    });
    return true;
  };
}

// ── World (Phase 2) ──────────────────────────────────────────

export function getUnlocked() {
  return useWorldStore.getState().unlocked;
}

export function getTransition() {
  return useWorldStore.getState().transition;
}

export function setTransition(transition) {
  useWorldStore.getState().setTransition(transition);
}

/** prompt: { id, text } or null. Only writes when it changes. */
export function setPrompt(prompt) {
  const cur = useWorldStore.getState().prompt;
  if ((cur?.id ?? null) === (prompt?.id ?? null) && cur?.text === prompt?.text) return;
  useWorldStore.getState().setPrompt(prompt);
}

export function showToast(text) {
  useWorldStore.getState().showToast(text);
}

export function setPhoneOpen(open) {
  usePhoneStore.getState().setOpen(open);
}

/** listener(unlockedIds) whenever the unlocked list changes. */
export function subscribeUnlocked(listener) {
  return useWorldStore.subscribe((s, prev) => {
    if (s.unlocked !== prev.unlocked) listener(s.unlocked);
  });
}

export function setObjective(text) {
  useWorldStore.getState().setObjective(text);
}

// ── Encounters (Phase 3) ─────────────────────────────────────

/** True when using this interactable starts the armed encounter. */
export function isArmedTarget(interactId) {
  const armed = useEncounterStore.getState().armed;
  return armed?.staging?.trigger === "interact" && armed.staging.target === interactId;
}

/** listener(flaggedIds) whenever the investigation flags change. */
export function subscribeFlags(listener) {
  return useEncounterStore.subscribe((s, prev) => {
    if (s.flagged !== prev.flagged) listener(s.flagged);
  });
}

/** listener(armedEncounter|null) whenever the armed encounter changes. */
export function subscribeArmed(listener) {
  return useEncounterStore.subscribe((s, prev) => {
    if (s.armed !== prev.armed) listener(s.armed);
  });
}

export function getArmed() {
  return useEncounterStore.getState().armed;
}
