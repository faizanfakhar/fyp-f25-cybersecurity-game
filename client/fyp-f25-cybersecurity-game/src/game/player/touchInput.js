// ============================================================
// touchInput.js — the on-screen controls' shared state and maths
// (Phase 9). TouchControls.jsx writes here; InputController reads
// it every frame, whichever scene is running. The maths is pure
// and unit tested.
// ============================================================

/** Below this the stick is at rest; past RUN_AT the player runs. */
export const DEAD_ZONE = 0.15;
export const RUN_AT = 0.85;
/** Touch drags are longer than mouse moves for the same turn. */
export const TOUCH_LOOK_GAIN = 2.2;

/**
 * Finger offset from the stick's centre → a stick axis.
 * y is "forward" (finger up the screen = +1).
 * @returns {{ x: number, y: number, magnitude: number }} magnitude in 0..1
 */
export function joystickAxis(dx, dy, radius) {
  if (!(radius > 0)) return { x: 0, y: 0, magnitude: 0 };
  const len = Math.hypot(dx, dy);
  if (len === 0) return { x: 0, y: 0, magnitude: 0 };
  const clamped = Math.min(len, radius) / radius;
  if (clamped < DEAD_ZONE) return { x: 0, y: 0, magnitude: 0 };
  // Rescale past the dead zone so movement starts smoothly at 0.
  const magnitude = (clamped - DEAD_ZONE) / (1 - DEAD_ZONE);
  return { x: (dx / len) * magnitude, y: (-dy / len) * magnitude, magnitude };
}

/** Where to draw the knob: the finger, held inside the base. */
export function knobOffset(dx, dy, radius) {
  const len = Math.hypot(dx, dy);
  if (len <= radius || len === 0) return { x: dx, y: dy };
  return { x: (dx / len) * radius, y: (dy / len) * radius };
}

const state = { x: 0, y: 0, magnitude: 0, lookDX: 0, lookDY: 0, jump: false };

export function setStick(axis) {
  state.x = axis.x;
  state.y = axis.y;
  state.magnitude = axis.magnitude;
}

export function addTouchLook(dx, dy) {
  state.lookDX += dx * TOUCH_LOOK_GAIN;
  state.lookDY += dy * TOUCH_LOOK_GAIN;
}

export function queueTouchJump() {
  state.jump = true;
}

/** The stick now: { x, y, magnitude, run }. */
export function readStick() {
  return { x: state.x, y: state.y, magnitude: state.magnitude, run: state.magnitude >= RUN_AT };
}

/** Look drag since the last call. */
export function consumeTouchLook() {
  const d = { dx: state.lookDX, dy: state.lookDY };
  state.lookDX = 0;
  state.lookDY = 0;
  return d;
}

export function consumeTouchJump() {
  const j = state.jump;
  state.jump = false;
  return j;
}

export function resetTouchInput() {
  Object.assign(state, { x: 0, y: 0, magnitude: 0, lookDX: 0, lookDY: 0, jump: false });
}
