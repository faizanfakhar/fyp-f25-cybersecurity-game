// ============================================================
// transitions.js — scene transition state and door routing.
// Pure logic, unit tested. Scenes ask canStart(); the fade
// overlay reads `phase`.
//
//   idle ──start──▶ fadingOut ──switched──▶ fadingIn ──done──▶ idle
//
// A transition that is already running blocks new ones, so walking
// back and forth over a door pad cannot queue two scene switches.
// ============================================================

export const PHASE = Object.freeze({
  IDLE: "idle",
  FADING_OUT: "fadingOut",
  FADING_IN: "fadingIn",
});

export const FADE_MS = 350;

export const initialTransition = () => ({ phase: PHASE.IDLE, from: null, to: null });

/** @returns {{ ok: true, state } | { ok: false, reason: string, state }} */
export function startTransition(state, { from, to }) {
  if (state.phase !== PHASE.IDLE) return { ok: false, reason: "busy", state };
  if (!to) return { ok: false, reason: "no-target", state };
  return { ok: true, state: { phase: PHASE.FADING_OUT, from, to } };
}

export function sceneSwitched(state) {
  if (state.phase !== PHASE.FADING_OUT) return state;
  return { ...state, phase: PHASE.FADING_IN };
}

export function transitionDone(state) {
  if (state.phase !== PHASE.FADING_IN) return state;
  return initialTransition();
}

/**
 * What happens when the player steps on a location's door.
 * @param {{ id: string, name: string, sceneKey?: string|null }} location
 * @param {string[]} unlocked ids of unlocked locations
 * @returns {{ type: "enter", sceneKey: string, locationId: string }
 *   | { type: "locked", message: string, locationId: string }
 *   | { type: "none" }}
 */
export function resolveDoor(location, unlocked) {
  if (!location?.sceneKey) return { type: "none" };
  if (!unlocked.includes(location.id)) {
    return {
      type: "locked",
      locationId: location.id,
      message: `${location.name} is locked. Finish the earlier locations to open it.`,
    };
  }
  return { type: "enter", sceneKey: location.sceneKey, locationId: location.id };
}

/**
 * Where the player stands after leaving a building: on the pavement in
 * front of that building's door, facing the road.
 * @param {{ x: number, z: number }} door door position on the front wall
 * @param {number} side +1 south side of the street, -1 north side
 * @param {number} [step] metres in front of the door
 */
export function exitSpawn(door, side, step = 3) {
  return {
    x: door.x,
    y: 1.2,
    z: door.z - side * step,
    // Camera behind the player, looking away from the building.
    yaw: side > 0 ? 0 : Math.PI,
  };
}

/** Is the player standing on a door pad? (XZ circle) */
export function onPad(player, pad, radius = 1.1) {
  return Math.hypot(player.x - pad.x, player.z - pad.z) <= radius;
}
