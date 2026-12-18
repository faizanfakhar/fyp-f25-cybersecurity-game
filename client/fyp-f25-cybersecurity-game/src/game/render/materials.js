// ============================================================
// materials.js — one factory for every surface in the world.
//
// medium / high: MeshStandardMaterial (lit by the sky / room
//   environment map: highlights, reflections on glass)
// low / phone:   MeshLambertMaterial with the same colour and
//   colour + normal maps (much cheaper per pixel)
//
// Materials are cached by their spec, so a whole street of the
// same plaster is one material (and one draw call once merged).
// ============================================================

import * as THREE from "three";
import { applySurface } from "./textures";

/** Pure: does this quality preset use physically based materials? */
export const isPbrQuality = (quality) => quality?.id === "medium" || quality?.id === "high";

let pbr = true;
const cache = new Map();
const custom = new Map(); // name → material made elsewhere (canvas textures…)

/** Register a hand-made material; specs with { custom: name } return it. */
export function registerMaterial(name, mat) {
  custom.set(name, mat);
  return mat;
}

/** Set once per scene from its quality preset (before building). */
export function setMaterialQuality(quality) {
  const next = isPbrQuality(quality);
  if (next !== pbr) cache.clear();
  pbr = next;
}
export const pbrEnabled = () => pbr;

/**
 * Canonical cache key of a spec (stable property order). Pure.
 * @param {object} spec
 */
export function materialKey(spec) {
  return Object.keys(spec)
    .filter((k) => spec[k] !== undefined && spec[k] !== null)
    .sort()
    .map((k) => `${k}=${spec[k]}`)
    .join(";");
}

/**
 * @param {{ color?: number, surface?: string, uvScale?: number,
 *   rough?: number, metal?: number, emissive?: number, glow?: number,
 *   opacity?: number, env?: number, doubleSided?: boolean,
 *   flat?: boolean }} spec
 *   surface  TEXTURE key (UVs must be in metres: StaticBatch does this)
 *   glow     emissive intensity (default 1 when emissive is set)
 *   env      environment-map intensity (glass > 1)
 *   flat     unlit look for screens and signs (MeshBasicMaterial)
 * @returns {THREE.Material}
 */
export function material(spec = {}) {
  if (spec.custom && custom.has(spec.custom)) return custom.get(spec.custom);
  const key = `${pbr ? "pbr" : "lam"}|${materialKey(spec)}`;
  let m = cache.get(key);
  if (m) return m;
  const { color = 0xffffff, surface, uvScale, rough = 0.85, metal = 0, emissive, glow, opacity, env, doubleSided, flat } = spec;
  const common = {
    color,
    ...(opacity !== undefined && opacity < 1 ? { transparent: true, opacity, depthWrite: false } : {}),
    ...(doubleSided ? { side: THREE.DoubleSide } : {}),
  };
  if (flat) {
    m = new THREE.MeshBasicMaterial({ ...common, toneMapped: false });
  } else if (pbr) {
    m = new THREE.MeshStandardMaterial({
      ...common,
      roughness: rough,
      metalness: metal,
      ...(env !== undefined ? { envMapIntensity: env } : {}),
      ...(emissive !== undefined ? { emissive, emissiveIntensity: glow ?? 1 } : {}),
    });
  } else {
    m = new THREE.MeshLambertMaterial({
      ...common,
      ...(emissive !== undefined ? { emissive, emissiveIntensity: glow ?? 1 } : {}),
    });
  }
  if (surface) applySurface(m, surface, { uvScale, color: !spec.detailOnly });
  m.name = key;
  cache.set(key, m);
  return m;
}

/** Tests only. */
export function __resetMaterials() {
  cache.clear();
  custom.clear();
  pbr = true;
}
