// ============================================================
// npc.js — ambient townspeople: walk a closed waypoint loop,
// pause briefly at some points. Pure maths, unit tested; the
// scene only copies the result onto a mesh.
// ============================================================

export const NPC_SPEED = 1.3; // m/s, a stroll
export const NPC_CULL_DISTANCE = 70; // hide beyond this many metres

/**
 * @typedef {{ points: {x:number,z:number,wait?:number}[], index: number,
 *   waitLeft: number, x: number, z: number, heading: number,
 *   speed: number, moving: boolean }} NpcState
 */

/** @returns {NpcState} */
export function createNpc(points, { start = 0, speed = NPC_SPEED } = {}) {
  if (!points || points.length < 2) throw new Error("NPC path needs at least 2 points");
  const p = points[start % points.length];
  return {
    points,
    index: (start + 1) % points.length, // heading towards the next point
    waitLeft: 0,
    x: p.x,
    z: p.z,
    heading: 0,
    speed,
    moving: true,
  };
}

/** Advance one NPC by dt seconds. Returns a new state object. */
export function stepNpc(npc, dt) {
  let { x, z, index, waitLeft, heading } = npc;
  if (waitLeft >= dt) {
    return { ...npc, waitLeft: waitLeft - dt, moving: false };
  }
  // A wait that ends mid-frame spends the rest of the frame walking.
  const walkTime = dt - waitLeft;
  waitLeft = 0;
  let budget = npc.speed * walkTime;
  let moving = true;
  // Loop so a large dt can pass more than one waypoint.
  for (let guard = 0; budget > 0 && guard < npc.points.length; guard++) {
    const target = npc.points[index];
    const dx = target.x - x;
    const dz = target.z - z;
    const dist = Math.hypot(dx, dz);
    if (dist > 1e-6) heading = Math.atan2(dx, dz);
    if (dist > budget) {
      x += (dx / dist) * budget;
      z += (dz / dist) * budget;
      budget = 0;
    } else {
      x = target.x;
      z = target.z;
      budget -= dist;
      index = (index + 1) % npc.points.length;
      if (target.wait) {
        waitLeft = target.wait;
        moving = false;
        break;
      }
    }
  }
  return { ...npc, x, z, index, waitLeft, heading, moving };
}

/** Far NPCs are hidden (and skip animation) to save draw calls. */
export function isCulled(npc, player, distance = NPC_CULL_DISTANCE) {
  return Math.hypot(npc.x - player.x, npc.z - player.z) > distance;
}

/** A rectangular loop on one pavement, e.g. between two x values. */
export function pavementLoop(x0, x1, zNear, zFar, wait = 0) {
  return [
    { x: x0, z: zNear },
    { x: x1, z: zNear, wait },
    { x: x1, z: zFar },
    { x: x0, z: zFar, wait },
  ];
}

/**
 * One step of an NPC following a target (the tailgater, #19): walk
 * toward it at `speed` but stop `keep` metres short, facing it.
 * @returns {{ x: number, z: number, heading: number, moving: boolean }}
 */
export function followStep(npc, target, dt, { speed = 1.7, keep = 1.4 } = {}) {
  const dx = target.x - npc.x;
  const dz = target.z - npc.z;
  const dist = Math.hypot(dx, dz);
  const heading = dist > 1e-6 ? Math.atan2(dx, dz) : npc.heading ?? 0;
  if (dist <= keep) return { x: npc.x, z: npc.z, heading, moving: false };
  const step = Math.min(speed * dt, dist - keep);
  return { x: npc.x + (dx / dist) * step, z: npc.z + (dz / dist) * step, heading, moving: step > 1e-4 };
}
