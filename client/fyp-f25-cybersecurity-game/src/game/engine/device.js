// ============================================================
// device.js — what kind of device the game runs on (Phase 9).
//   touch UI   virtual joystick, look-drag and buttons instead of
//              keyboard + pointer lock (phones, tablets, the app)
//   native app the Expo app's WebView (see services/nativeBridge)
// Read once: a device does not change while the game runs.
// ============================================================

import { isNativeApp } from "../../services/nativeBridge";

/**
 * Pure: should the game show touch controls?
 * @param {{ nativeApp?: boolean, coarse?: boolean, anyFine?: boolean, touchPoints?: number }} caps
 */
export function wantsTouchUi({ nativeApp = false, coarse = false, anyFine = false, touchPoints = 0 } = {}) {
  if (nativeApp) return true;
  // A touch laptop with a mouse or trackpad keeps the desktop controls.
  return coarse && !anyFine && touchPoints > 0;
}

function readTouchCaps() {
  if (typeof window === "undefined") return {};
  const mq = (q) => window.matchMedia?.(q).matches ?? false;
  return {
    nativeApp: isNativeApp(),
    coarse: mq("(pointer: coarse)"),
    anyFine: mq("(any-pointer: fine)"),
    touchPoints: window.navigator?.maxTouchPoints ?? 0,
  };
}

// ?touch=1 / ?touch=0 forces the mode (desktop testing of the touch UI).
function forcedTouch() {
  if (typeof window === "undefined") return null;
  const v = new URLSearchParams(window.location.search).get("touch");
  return v === "1" ? true : v === "0" ? false : null;
}

let cached = null;
export function isTouchUi() {
  if (cached === null) cached = forcedTouch() ?? wantsTouchUi(readTouchCaps());
  return cached;
}

export const IS_NATIVE_APP = isNativeApp();

/**
 * Frame-rate stats: always in dev, in the app (forwarded to it for
 * on-device measurements), or with ?fps=1 in a production build.
 */
export const STATS_ENABLED =
  import.meta.env.DEV ||
  IS_NATIVE_APP ||
  (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("fps") === "1");
