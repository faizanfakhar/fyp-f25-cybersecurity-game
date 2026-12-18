// ============================================================
// occlusion.js — which street-tree canopies stand between the
// follow camera and the player, so CityScene can hide them (the
// trunk stays). Walls pull the camera in (ThirdPersonCamera's
// ray); leaves are not solid, and pulling in under every tree
// along the pavement would make the camera jump. Pure maths:
// unit tested.
// ============================================================

/** The canopy as a sphere in tree space, before the tree's scale (see street.js TREE). */
export const CANOPY = Object.freeze({ y: 4.6, radius: 1.8 });

/** Is the segment a→b within r of point c? Points are { x, y, z }. */
export function segmentNearPoint(a, b, c, r) {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const abz = b.z - a.z;
  const len2 = abx * abx + aby * aby + abz * abz;
  let t = len2 > 0 ? ((c.x - a.x) * abx + (c.y - a.y) * aby + (c.z - a.z) * abz) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  const dx = a.x + abx * t - c.x;
  const dy = a.y + aby * t - c.y;
  const dz = a.z + abz * t - c.z;
  return dx * dx + dy * dy + dz * dz <= r * r;
}

/**
 * Indices of the trees whose canopy blocks the view from eye to target
 * (the camera and the player's head), including a camera inside one.
 * @param {{ x: number, z: number, scale?: number }[]} trees
 * @returns {Set<number>}
 */
export function occludingCanopies(trees, eye, target, { pad = 0.25 } = {}) {
  const hit = new Set();
  // Only trees near the view line can block it: a cheap 2D reject first.
  const minX = Math.min(eye.x, target.x) - 3;
  const maxX = Math.max(eye.x, target.x) + 3;
  trees.forEach((t, i) => {
    if (t.x < minX || t.x > maxX) return;
    const s = t.scale ?? 1;
    const centre = { x: t.x, y: CANOPY.y * s, z: t.z };
    if (segmentNearPoint(eye, target, centre, CANOPY.radius * s + pad)) hit.add(i);
  });
  return hit;
}
