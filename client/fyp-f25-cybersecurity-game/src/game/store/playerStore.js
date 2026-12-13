// ============================================================
// playerStore.js — where the player is and the HUD meters.
// Meters are display placeholders until Phase 3: the server's
// worldState becomes the source of truth then.
// ============================================================

import { create } from "zustand";

export const INITIAL_METERS = Object.freeze({
  securityHealth: 100,
  bankBalance: 50000, // rupees
  privacy: 100,
});

const initialState = () => ({
  position: { x: 0, y: 0, z: 0 },
  location: "street",
  meters: { ...INITIAL_METERS },
});

export const usePlayerStore = create((set) => ({
  ...initialState(),

  setPosition: ({ x, y, z }) => set({ position: { x, y, z } }),
  setLocation: (location) => set({ location }),
  setMeters: (partial) => set((s) => ({ meters: { ...s.meters, ...partial } })),
  reset: () => set(initialState()),
}));
