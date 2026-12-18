// ============================================================
// movement.js — input → world-space movement maths for the
// third-person controller. Pure functions, unit tested.
//
// Conventions (three.js, Y up):
//   yaw = 0   camera sits on +Z behind the player, looking -Z
//   forward   = (-sin yaw, -cos yaw)   on the XZ plane
//   right     = ( cos yaw, -sin yaw)
// ============================================================

export const WALK_SPEED = 4.5; // m/s
export const RUN_SPEED = 8;
export const JUMP_VELOCITY = 5.5;

export const PITCH_MIN = -0.35; // looking slightly up at the player
export const PITCH_MAX = 1.1; // looking down from above

/**
 * @param {{ forward: boolean, back: boolean, left: boolean, right: boolean }} keys
 * @param {number} yaw camera yaw in radians
 * @returns {{ x: number, z: number }} unit vector (or zero) in world space
 */
export function moveDirection(keys, yaw) {
  const f = (keys.forward ? 1 : 0) - (keys.back ? 1 : 0);
  const r = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  if (f === 0 && r === 0) return { x: 0, z: 0 };

  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  const x = -sin * f + cos * r;
  const z = -cos * f - sin * r;
  const len = Math.hypot(x, z);
  return { x: x / len, z: z / len };
}

/** Horizontal velocity for this frame. */
export function moveVelocity(keys, yaw, running) {
  const dir = moveDirection(keys, yaw);
  const speed = running ? RUN_SPEED : WALK_SPEED;
  return { x: dir.x * speed, z: dir.z * speed };
}

/**
 * Touch stick → horizontal velocity (Phase 9). The stick's y is
 * forward, x is right; walking speed grows with the push, and a push
 * past runAt runs.
 * @param {{ x: number, y: number, magnitude: number }} stick
 * @param {number} runAt stick magnitude where running starts
 */
export function stickVelocity(stick, yaw, runAt = 0.85) {
  if (!stick || !(stick.magnitude > 0)) return { x: 0, z: 0 };
  const len = Math.hypot(stick.x, stick.y);
  if (len === 0) return { x: 0, z: 0 };
  const f = stick.y / len;
  const r = stick.x / len;
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  const running = stick.magnitude >= runAt;
  const speed = running ? RUN_SPEED : WALK_SPEED * Math.min(1, stick.magnitude / runAt);
  return { x: (-sin * f + cos * r) * speed, z: (-cos * f - sin * r) * speed };
}

/** Rotation around Y that makes a model facing +Z look along dir. */
export function facingAngle(dir) {
  return Math.atan2(dir.x, dir.z);
}

/** Shortest-path angle interpolation, t in [0, 1]. */
export function lerpAngle(from, to, t) {
  let delta = (to - from) % (Math.PI * 2);
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return from + delta * t;
}

/** Apply a mouse delta to the camera angles. */
export function applyLook({ yaw, pitch }, dx, dy, sensitivity = 1, invertY = false) {
  const k = 0.0025 * sensitivity;
  const nextPitch = pitch + (invertY ? -dy : dy) * k;
  return {
    yaw: yaw - dx * k,
    pitch: Math.min(PITCH_MAX, Math.max(PITCH_MIN, nextPitch)),
  };
}

/** Frame-rate independent smoothing factor for exponential lerp. */
export function damp(lambda, dtSeconds) {
  return 1 - Math.exp(-lambda * dtSeconds);
}

/**
 * Where the camera wants to be, before wall collision.
 * @returns {{ x: number, y: number, z: number }}
 */
export function cameraOffset(yaw, pitch, distance) {
  const horizontal = Math.cos(pitch) * distance;
  return {
    x: Math.sin(yaw) * horizontal,
    y: Math.sin(pitch) * distance,
    z: Math.cos(yaw) * horizontal,
  };
}
