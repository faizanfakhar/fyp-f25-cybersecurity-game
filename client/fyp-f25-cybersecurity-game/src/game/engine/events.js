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

  // The Expo app went to the background / came back (Phase 9): the game
  // loop and its sounds stop, and resume where they were
  APP_BACKGROUND: "app:background",
  APP_FOREGROUND: "app:foreground",

  // Phone (P key or HUD button)
  PHONE_TOGGLE: "phone:toggle", // overlay or input asks to open/close the phone
  PHONE_OPENED: "phone:opened",
  PHONE_CLOSED: "phone:closed",

  // World
  INTERACT: "world:interact", // payload: { id, kind, label, data, sceneKey }
  INTERACT_REQUEST: "world:interact-request", // touch "use" button (desktop uses E)
  LOCATION_CHANGED: "world:location", // payload: { id, name, sceneKey }
  DOOR_LOCKED: "world:door-locked", // payload: { locationId, message }

  // Encounters (Phase 3): systems/ScenarioRunner.js owns the flow
  ENCOUNTER_BEGIN_REQUEST: "encounter:begin-request", // UI asks to start the armed one; payload: { id }
  ENCOUNTER_RESPOND: "encounter:respond", // defence UI answer; payload: request body
  ENCOUNTER_DEFER: "encounter:defer", // "not now" on an unavailable mini-game
  ENCOUNTER_CLOSE: "encounter:close", // debrief dismissed (a click: may re-lock the pointer)
  ENCOUNTER_UI_OPENED: "encounter:ui-opened", // scene releases the pointer and freezes input
  ENCOUNTER_UI_CLOSED: "encounter:ui-closed", // scene re-locks the pointer
  INVESTIGATE_START: "investigate:start", // payload: { target, hotspots }
  INVESTIGATE_END: "investigate:end",
  SCREEN_FOCUS: "encounter:screen-focus", // camera frames a terminal / PC screen; payload: { target }
  SCREEN_FOCUS_END: "encounter:screen-focus-end",
  SHOP_OPEN: "shop:open", // the upgrades kiosk was used
  SHOP_CLOSE: "shop:close",
  HOTSPOT_TOGGLE: "investigate:hotspot", // payload: { id } (3D click or panel)
  MINIGAME_LAUNCH: "minigame:launch", // payload: { gameId, params }
  MINIGAME_RESULT: "minigame:result", // payload: { gameId, score, durationMs, events }
  MINIGAME_ABORT: "minigame:abort", // close any open mini-game without a result (final event timer ran out)
  GAME_ENDING: "game:ending", // the story is finished: ending cutscene, results, credits
  ENDING_CLOSE: "game:ending-close", // the ending overlay was closed (back to the city / New Game+)
  RECONNECT: "world:reconnect", // the offline banner's Retry: reload the world and re-arm this location

  // Intro (Phase 4): the overlay times captions, the city scene moves the camera
  INTRO_SHOT: "intro:shot", // payload: { index }
  INTRO_END: "intro:end",

  // Settings
  QUALITY_CHANGED: "settings:quality", // payload: resolved preset object

  // Dev diagnostics
  STATS: "debug:stats", // payload: { fps, drawCalls, triangles }
});
