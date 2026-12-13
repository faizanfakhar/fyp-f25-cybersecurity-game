// ============================================================
// worldStore.js — state of the city the overlays show.
//   unlocked     location ids the player may enter. Home and the
//                Street for now; Phase 3 reads them from the
//                server-written worldState instead.
//   objective    one line under the location name in the HUD
//   transition   scene fade state (see systems/transitions.js)
//   prompt       the interaction prompt, or null
//   toast        short message, e.g. "Mail Centre is locked"
// ============================================================

import { create } from "zustand";
import { initialTransition } from "../systems/transitions";

export const DEFAULT_UNLOCKED = Object.freeze(["home", "street"]);

const initialState = () => ({
  unlocked: [...DEFAULT_UNLOCKED],
  objective: "Explore the street, then head home.",
  transition: initialTransition(),
  prompt: null, // { id, text }
  toast: null, // { id, text }
});

let toastSeq = 0;

export const useWorldStore = create((set) => ({
  ...initialState(),

  setUnlocked: (ids) => set({ unlocked: [...new Set(ids)] }),
  unlock: (id) => set((s) => ({ unlocked: s.unlocked.includes(id) ? s.unlocked : [...s.unlocked, id] })),
  setObjective: (objective) => set({ objective }),
  setTransition: (transition) => set({ transition }),
  setPrompt: (prompt) => set({ prompt }),
  showToast: (text) => set({ toast: { id: ++toastSeq, text } }),
  clearToast: (id) => set((s) => (s.toast?.id === id ? { toast: null } : s)),
  reset: () => set(initialState()),
}));
