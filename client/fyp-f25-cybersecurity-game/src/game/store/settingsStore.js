// ============================================================
// settingsStore.js — player preferences, saved in localStorage.
// (Phase 10 moves them to the user's profile.)
// ============================================================

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { QUALITY_LEVELS } from "../engine/quality";

export const QUALITY_SETTINGS = ["auto", ...QUALITY_LEVELS];

export const DEFAULT_SETTINGS = Object.freeze({
  quality: "auto",
  mouseSensitivity: 1, // 0.2 .. 3
  invertY: false,
  volume: 0.8, // 0 .. 1
});

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Node (Vitest) has no localStorage; fall back to an in-memory map.
const memory = new Map();
const memoryStorage = {
  getItem: (k) => memory.get(k) ?? null,
  setItem: (k, v) => memory.set(k, v),
  removeItem: (k) => memory.delete(k),
};

export const useSettingsStore = create(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,

      setQuality: (quality) => {
        if (QUALITY_SETTINGS.includes(quality)) set({ quality });
      },
      setMouseSensitivity: (v) => set({ mouseSensitivity: clamp(Number(v) || 1, 0.2, 3) }),
      setInvertY: (invertY) => set({ invertY: Boolean(invertY) }),
      setVolume: (v) => set({ volume: clamp(Number(v), 0, 1) }),
      resetSettings: () => set({ ...DEFAULT_SETTINGS }),
    }),
    {
      name: "cybercity-settings",
      version: 1,
      storage: createJSONStorage(() =>
        typeof localStorage !== "undefined" ? localStorage : memoryStorage,
      ),
    },
  ),
);
