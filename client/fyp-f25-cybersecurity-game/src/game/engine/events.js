// ============================================================
// events.js — every EventBus event name, in one place.
// React overlays and Phaser scenes import these constants
// instead of typing strings, so a typo fails loudly.
// ============================================================

export const EVENTS = Object.freeze({
  // Boot / lifecycle
  BOOT_PROGRESS: "boot:progress", // payload: number 0..1
  GAME_READY: "game:ready", // CityScene finished create()
  GAME_ERROR: "game:error", // payload: { message }

  // Pause / pointer lock
  PAUSE: "game:pause", // pointer lock lost or Esc pressed
  RESUME_REQUEST: "game:resume-request", // overlay asks the game to re-lock the pointer
  POINTER_LOCK_CHANGE: "input:pointer-lock", // payload: boolean

  // Settings
  QUALITY_CHANGED: "settings:quality", // payload: resolved preset object

  // Dev diagnostics
  STATS: "debug:stats", // payload: { fps, drawCalls, triangles }
});
