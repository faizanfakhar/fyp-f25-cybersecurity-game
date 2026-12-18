// ============================================================
// nativeApp.js — the game's reactions to the Expo app (Phase 9):
//   pause   the app went to the background: pause the session,
//           stop the game loop and sounds
//   resume  back in front: restart them, and play on if the
//           player was playing before
//   back    Android back button: close the phone, pause, or
//           (from the pause menu / start card) leave the game
// It also forwards the frame rate to the app, which logs it for
// on-device measurements. No-op outside the app.
// ============================================================

import EventBus from "../engine/EventBus";
import { EVENTS } from "../engine/events";
import { SESSION_STATUS } from "../store/sessionStore";
import { getSessionStatus } from "../store/bridge";
import { audio } from "../minigames/sfx";
import { isNativeApp, onNativeCommand, postToNative } from "../../services/nativeBridge";

const STATS_EVERY_MS = 5000;

/**
 * Pure: what the Android back button does in a session state.
 * @returns {"close-phone"|"pause"|"exit"|"none"}
 */
export function backAction(status) {
  switch (status) {
    case SESSION_STATUS.PHONE:
      return "close-phone";
    case SESSION_STATUS.PLAYING:
      return "pause";
    case SESSION_STATUS.PAUSED:
    case SESSION_STATUS.READY:
    case SESSION_STATUS.LOADING:
    case SESSION_STATUS.ERROR:
      return "exit";
    default:
      // An encounter or the intro needs an answer on screen first.
      return "none";
  }
}

/** Leave the game: back to the app's screens. */
export function exitToApp() {
  return postToNative("exit");
}

export function startNativeAppLink() {
  if (!isNativeApp()) return () => {};
  let resumePlaying = false;
  let lastStats = 0;

  const offCommands = onNativeCommand((command) => {
    const status = getSessionStatus();
    if (command === "pause") {
      resumePlaying = status === SESSION_STATUS.PLAYING;
      if (resumePlaying) EventBus.emit(EVENTS.PAUSE);
      EventBus.emit(EVENTS.APP_BACKGROUND);
      audio()?.suspend?.().catch?.(() => {});
    } else if (command === "resume") {
      EventBus.emit(EVENTS.APP_FOREGROUND);
      audio()?.resume?.().catch?.(() => {});
      if (resumePlaying && getSessionStatus() === SESSION_STATUS.PAUSED) EventBus.emit(EVENTS.RESUME_REQUEST);
      resumePlaying = false;
    } else if (command === "back") {
      const action = backAction(status);
      if (action === "close-phone") EventBus.emit(EVENTS.PHONE_TOGGLE);
      else if (action === "pause") EventBus.emit(EVENTS.PAUSE);
      else if (action === "exit") exitToApp();
    }
  });

  const offStats = EventBus.on(EVENTS.STATS, (stats) => {
    const now = performance.now();
    if (now - lastStats < STATS_EVERY_MS) return;
    lastStats = now;
    postToNative("stats", stats);
  });

  return () => {
    offCommands();
    offStats();
  };
}
