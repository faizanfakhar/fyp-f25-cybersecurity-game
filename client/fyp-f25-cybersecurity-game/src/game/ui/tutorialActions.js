// ============================================================
// tutorialActions.js — the intro's start / finish actions, shared
// by GameOverlay's READY panel and IntroOverlay (Tutorial.jsx).
// ============================================================

import EventBus from "../engine/EventBus";
import { EVENTS } from "../engine/events";
import { useTutorialStore } from "../store/tutorialStore";
import { useSessionStore, SESSION_STATUS } from "../store/sessionStore";

/** READY panel's button for a new player: starts the intro instead of play. */
export function startIntro() {
  useTutorialStore.getState().startIntro();
  useSessionStore.getState().setStatus(SESSION_STATUS.CUTSCENE);
  EventBus.emit(EVENTS.INTRO_SHOT, { index: 0 });
}

export function beginPlaying() {
  const t = useTutorialStore.getState();
  t.endIntro();
  if (t.wanted) t.startSteps();
  EventBus.emit(EVENTS.INTRO_END);
  // If the browser refuses the lock, the READY panel's "Click to play" remains.
  useSessionStore.getState().setStatus(SESSION_STATUS.READY);
  EventBus.emit(EVENTS.RESUME_REQUEST); // inside the click: pointer lock allowed
}
