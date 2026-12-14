// ============================================================
// fit.js — how a model is scaled and moved so it matches the size
// and pivot of the placeholder it replaces. Pure maths: used by
// scripts/optimize-assets.mjs (to write the manifest) and tested.
//
// Every model ends up with its pivot centred in X/Z and on the
// floor (y = 0), like the placeholder prefabs.
// ============================================================

const AXES = { x: 0, y: 1, z: 2 };

/**
 * @param {{ min: number[], max: number[] }} bounds raw model bounds
 * @param {{ x?: number, y?: number, z?: number, max?: number }} fit target size of one axis (m)
 * @param {{ lift?: number, center?: boolean }} [opts] center: false keeps
 *   the model's own X/Z origin (e.g. a street light whose pivot is the pole)
 * @returns {{ scale: number, offset: number[], size: number[] }}
 */
export function computeFit(bounds, fit, { lift = 0, center = true } = {}) {
  const raw = bounds.max.map((v, i) => v - bounds.min[i]);
  const [axis, target] = Object.entries(fit ?? {})[0] ?? ["max", 1];
  const rawSize = axis === "max" ? Math.max(...raw) : raw[AXES[axis]];
  if (!(rawSize > 0) || !(target > 0)) throw new Error(`Cannot fit along ${axis}: size ${rawSize}, target ${target}`);
  const scale = target / rawSize;
  const mid = (i) => (center ? ((bounds.min[i] + bounds.max[i]) / 2) * scale : 0);
  const offset = [-mid(0), -bounds.min[1] * scale + lift, -mid(2)];
  return {
    scale: round(scale),
    offset: offset.map(round),
    size: raw.map((v) => round(v * scale)),
  };
}

const round = (v) => Math.round(v * 10000) / 10000 || 0;
