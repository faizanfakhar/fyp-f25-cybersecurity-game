// ============================================================
// uv.js — world-space texture coordinates. Merged static geometry
// (StaticBatch) gets UVs in metres, projected along each face's
// dominant normal axis (box mapping), so one material tiles at the
// same real-world size on every wall, floor and kerb it covers.
// Pure: unit tested.
// ============================================================

/**
 * Box-projected UVs from world positions and normals.
 * @param {ArrayLike<number>} positions xyz per vertex (world space)
 * @param {ArrayLike<number>} normals xyz per vertex (world space)
 * @param {number} [scale=1] UV units per metre
 * @returns {Float32Array} uv per vertex
 */
export function boxProjectUVs(positions, normals, scale = 1) {
  const n = positions.length / 3;
  const uv = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const x = positions[i * 3];
    const y = positions[i * 3 + 1];
    const z = positions[i * 3 + 2];
    const ax = Math.abs(normals[i * 3]);
    const ay = Math.abs(normals[i * 3 + 1]);
    const az = Math.abs(normals[i * 3 + 2]);
    let u;
    let v;
    if (ay >= ax && ay >= az) {
      u = x; // floors and roofs: plan view
      v = z;
    } else if (ax >= az) {
      u = normals[i * 3] > 0 ? -z : z; // side walls: keep the texture upright, unmirrored
      v = y;
    } else {
      u = normals[i * 3 + 2] > 0 ? x : -x;
      v = y;
    }
    uv[i * 2] = u * scale;
    uv[i * 2 + 1] = v * scale;
  }
  return uv;
}

/** Texture repeat for UVs in metres: one tile covers `tileMetres`. */
export const repeatFor = (tileMetres, uvScale = 1) => 1 / (Math.max(tileMetres, 0.01) * uvScale);
