// ============================================================
// captionStore.js — on-screen captions (Phase 10 accessibility):
// speech ("Caller: …") and sound cues ("[Phone buzzes]"). Shown
// only when the Subtitles setting is on; each caption expires on
// its own. ui/Captions.jsx renders them.
// ============================================================

import { create } from "zustand";
import { useSettingsStore } from "./settingsStore";

const MAX = 3;
let seq = 0;

export const useCaptionStore = create((set) => ({
  captions: [], // { id, speaker, text, kind: "speech" | "sound", until }
  // Open modal cards that show the captions inside themselves (encounter/
  // Card): while any is open the floating captions step aside, so they
  // never cover the message or options the player must read.
  hosts: 0,
  hostOpened: () => set((s) => ({ hosts: s.hosts + 1 })),
  hostClosed: () => set((s) => ({ hosts: Math.max(0, s.hosts - 1) })),
  add: (caption) => set((s) => ({ captions: [...s.captions, caption].slice(-MAX) })),
  remove: (id) => set((s) => ({ captions: s.captions.filter((c) => c.id !== id) })),
  clear: () => set({ captions: [] }),
}));

/** Reading time: ~15 characters a second, at least 2.5 s. */
export const captionMs = (text) => Math.max(2500, Math.min(12000, (String(text).length / 15) * 1000));

/** Show a caption if subtitles are on. Returns its id (or null). */
export function caption(text, { speaker = null, kind = "speech", ms } = {}) {
  if (!useSettingsStore.getState().subtitles || !text) return null;
  const id = `c${(seq += 1)}`;
  const duration = ms ?? captionMs(text);
  useCaptionStore.getState().add({ id, speaker, text, kind, until: Date.now() + duration });
  setTimeout(() => useCaptionStore.getState().remove(id), duration);
  return id;
}

/** A sound cue in brackets: [Alarm sounding]. */
export const soundCaption = (text, ms = 2500) => caption(`[${text}]`, { kind: "sound", ms });
