// ============================================================
// settingsStore.js — player preferences. Saved in localStorage for
// an instant start, and on the player's profile through the API
// (services/settingsSync.js) so they follow the account.
//
// Accessibility (Phase 10): subtitles, colour-safe palette,
// reduced motion, text size and remappable keys. Volume is a
// master level with separate music and effects levels.
// ============================================================

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { QUALITY_LEVELS } from "../engine/quality";
import { DEFAULT_KEYS, normalizeKeys, rebind } from "../player/keyBindings";

export const QUALITY_SETTINGS = ["auto", ...QUALITY_LEVELS];
export const TEXT_SIZES = Object.freeze(["normal", "large", "xlarge"]);

const prefersReducedMotion = () =>
  typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export const DEFAULT_SETTINGS = Object.freeze({
  quality: "auto",
  mouseSensitivity: 1, // 0.2 .. 3
  invertY: false,
  volume: 0.8, // master, 0 .. 1
  musicVolume: 0.6,
  sfxVolume: 0.9,
  subtitles: true,
  colourSafe: false,
  reducedMotion: false, // the first start follows the system setting (initialSettings)
  textSize: "normal",
  keys: DEFAULT_KEYS,
});

/** The keys saved to the profile and compared by the sync. */
export const SETTING_KEYS = Object.freeze(Object.keys(DEFAULT_SETTINGS));

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const unit = (v, fallback) => (Number.isFinite(Number(v)) ? clamp(Number(v), 0, 1) : fallback);

/** Clean any stored or received settings object into a valid one. */
export function sanitizeSettings(input = {}) {
  const s = { ...DEFAULT_SETTINGS, ...(input && typeof input === "object" ? input : {}) };
  return {
    quality: QUALITY_SETTINGS.includes(s.quality) ? s.quality : DEFAULT_SETTINGS.quality,
    mouseSensitivity: clamp(Number(s.mouseSensitivity) || 1, 0.2, 3),
    invertY: Boolean(s.invertY),
    volume: unit(s.volume, DEFAULT_SETTINGS.volume),
    musicVolume: unit(s.musicVolume, DEFAULT_SETTINGS.musicVolume),
    sfxVolume: unit(s.sfxVolume, DEFAULT_SETTINGS.sfxVolume),
    subtitles: Boolean(s.subtitles),
    colourSafe: Boolean(s.colourSafe),
    reducedMotion: Boolean(s.reducedMotion),
    textSize: TEXT_SIZES.includes(s.textSize) ? s.textSize : "normal",
    keys: normalizeKeys(s.keys),
  };
}

/** Pick the saved fields out of the store state. */
export const pickSettings = (state) => Object.fromEntries(SETTING_KEYS.map((k) => [k, state[k]]));

const initialSettings = () => ({ ...DEFAULT_SETTINGS, reducedMotion: prefersReducedMotion() });

// Node (Vitest) has no localStorage; fall back to an in-memory map.
const memory = new Map();
const memoryStorage = {
  getItem: (k) => memory.get(k) ?? null,
  setItem: (k, v) => memory.set(k, v),
  removeItem: (k) => memory.delete(k),
};

export const useSettingsStore = create(
  persist(
    (set, get) => ({
      ...initialSettings(),

      setQuality: (quality) => {
        if (QUALITY_SETTINGS.includes(quality)) set({ quality });
      },
      setMouseSensitivity: (v) => set({ mouseSensitivity: clamp(Number(v) || 1, 0.2, 3) }),
      setInvertY: (invertY) => set({ invertY: Boolean(invertY) }),
      setVolume: (v) => set({ volume: clamp(Number(v), 0, 1) }),
      setMusicVolume: (v) => set({ musicVolume: clamp(Number(v), 0, 1) }),
      setSfxVolume: (v) => set({ sfxVolume: clamp(Number(v), 0, 1) }),
      setSubtitles: (on) => set({ subtitles: Boolean(on) }),
      setColourSafe: (on) => set({ colourSafe: Boolean(on) }),
      setReducedMotion: (on) => set({ reducedMotion: Boolean(on) }),
      setTextSize: (size) => {
        if (TEXT_SIZES.includes(size)) set({ textSize: size });
      },
      /** @returns {{ swappedWith: string|null } | { error: string }} */
      bindKey: (action, code) => {
        const out = rebind(get().keys, action, code);
        if (out.error) return out;
        set({ keys: out.keys });
        return { swappedWith: out.swappedWith };
      },
      resetKeys: () => set({ keys: { ...DEFAULT_KEYS } }),
      /** Settings loaded from the profile replace the local ones. */
      applySettings: (input) => set(sanitizeSettings({ ...pickSettings(get()), ...input })),
      resetSettings: () => set({ ...DEFAULT_SETTINGS, keys: { ...DEFAULT_KEYS } }),
    }),
    {
      name: "cybercity-settings",
      version: 2,
      // v1 had quality, sensitivity, invertY and volume only.
      migrate: (persisted) => sanitizeSettings({ ...initialSettings(), ...persisted }),
      merge: (persisted, current) => ({ ...current, ...sanitizeSettings({ ...pickSettings(current), ...persisted }) }),
      partialize: pickSettings,
      storage: createJSONStorage(() => (typeof localStorage !== "undefined" ? localStorage : memoryStorage)),
    },
  ),
);

/** Effective linear gains for the audio buses (master × channel). */
export const busGains = ({ volume, musicVolume, sfxVolume }) => ({
  music: unit(volume, 0) * unit(musicVolume, 0),
  sfx: unit(volume, 0) * unit(sfxVolume, 0),
  ambience: unit(volume, 0) * unit(sfxVolume, 0) * 0.8,
});
