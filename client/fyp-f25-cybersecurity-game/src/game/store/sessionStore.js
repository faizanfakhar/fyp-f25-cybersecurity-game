// ============================================================
// sessionStore.js — state of the current play session.
//   loading → ready (click to play) → playing ⇄ paused
//                                     playing ⇄ phone
//   any → error
// Only "playing" lets the player move; the phone and the pause
// menu both release the pointer and freeze input.
// ============================================================

import { create } from "zustand";

export const SESSION_STATUS = Object.freeze({
  LOADING: "loading",
  READY: "ready",
  PLAYING: "playing",
  PAUSED: "paused",
  PHONE: "phone",
  ERROR: "error",
});

const initialState = () => ({
  status: SESSION_STATUS.LOADING,
  loadProgress: 0,
  error: null,
  pointerLocked: false,
});

export const useSessionStore = create((set) => ({
  ...initialState(),

  setLoadProgress: (p) => set({ loadProgress: Math.min(1, Math.max(0, p)) }),
  setStatus: (status) => set({ status }),
  setPointerLocked: (pointerLocked) => set({ pointerLocked }),
  fail: (message) => set({ status: SESSION_STATUS.ERROR, error: message }),
  reset: () => set(initialState()),
}));
