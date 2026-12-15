// ============================================================
// encounterStore.js — the encounter the overlays show. Written by
// systems/ScenarioRunner.js only; React reads it.
//
//   phase   idle      nothing on screen (an encounter may be armed)
//           defence   story, Cyber Sense hint and the defence UI for
//                     active.defence.type
//           sending   waiting for the server to judge
//           debrief   result card
//   armed   the location's armed encounter (staging only), or null
//   live    true once an attack has fired (SMS arrived, call ringing,
//           object used): drives the Cyber Sense pulse
//   active  begin payload: { id, title, story, hint, cyberSense, defence }
//   talk    T only: { node, transcript: [{ speaker, text } | { you }] }
//   flagged I only: hotspot ids the player flagged
//   preset  D only: options ticked from outside the panel (Authenticator Deny)
//   result  final result from the server (debrief, stars, meters)
//   final   F only (#28): { begun, endsAt, alerts: [{ id, location, label, done }] }
//           while the city-wide alert runs; null otherwise
//   ending  true after the debrief of the finished story: the ending
//           cutscene, results and credits are on screen
// ============================================================

import { create } from "zustand";

export const ENCOUNTER_PHASE = Object.freeze({
  IDLE: "idle",
  DEFENCE: "defence",
  SENDING: "sending",
  DEBRIEF: "debrief",
});

const initialState = () => ({
  phase: ENCOUNTER_PHASE.IDLE,
  armed: null,
  live: false,
  active: null,
  talk: null,
  flagged: [],
  preset: [],
  result: null,
  final: null,
  ending: false,
  error: null,
  online: true,
});

export const useEncounterStore = create((set) => ({
  ...initialState(),
  patch: (partial) => set(partial),
  toggleFlag: (id) =>
    set((s) => ({ flagged: s.flagged.includes(id) ? s.flagged.filter((f) => f !== id) : [...s.flagged, id] })),
  reset: () => set(initialState()),
}));
