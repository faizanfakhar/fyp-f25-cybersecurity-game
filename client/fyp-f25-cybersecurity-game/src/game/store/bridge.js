// ============================================================
// bridge.js — the only way Phaser code touches the stores.
// Scenes call these helpers instead of importing stores, so the
// coupling stays in one file and per-frame writes are throttled.
// ============================================================

import { usePlayerStore } from "./playerStore";
import { useSettingsStore } from "./settingsStore";
import { useSessionStore, SESSION_STATUS } from "./sessionStore";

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
