// ============================================================
// props.js — low-poly prop kit used until (and alongside) the
// CC0 models. Two ways to draw props cheaply:
//
//  StaticBatch     one-off props: every part is baked into one
//                  merged mesh per colour (a whole room = a handful
//                  of draw calls)
//  addInstanced    repeated props (trees, benches, cars): one
//                  InstancedMesh per prefab part, per-instance
//                  colour optional
//
// A prefab is a list of parts: { shape, size, at, color, rotY? }
//   shape  box [w,h,d] | cyl [rTop,rBottom,h] | cone [r,h] | sphere [r]
//   at     [x,y,z] offset from the prop origin (y up, origin on floor)
// Optional look (render/materials.js): surface (texture key), uvScale,
//   rough, metal, emissive, glow, opacity, env, flat.
// Parts get UVs in metres (box-projected), so textures tile at their
// real-world size across merged geometry.
// ============================================================

import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { material as makeMaterial, materialKey } from "../../render/materials";
import { boxProjectUVs } from "../../render/uv";

/** The material spec of a part (see render/materials.js). */
export const LOOK_KEYS = ["custom", "color", "surface", "uvScale", "rough", "metal", "emissive", "glow", "opacity", "env", "flat", "doubleSided", "detailOnly"];
export function partLook(part, overrides = {}) {
  const spec = {};
  for (const k of LOOK_KEYS) if (part[k] !== undefined) spec[k] = part[k];
  return { ...spec, ...overrides };
}

/** Replace a geometry's UVs with box-projected ones in metres (positions as they are now). */
export function setWorldUVs(geometry) {
  const pos = geometry.getAttribute("position");
  const nor = geometry.getAttribute("normal");
  if (!pos || !nor) return geometry;
  geometry.setAttribute("uv", new THREE.BufferAttribute(boxProjectUVs(pos.array, nor.array), 2));
  return geometry;
}

const SEGMENTS = 10;

export function partGeometry(part) {
  const s = part.size;
  switch (part.shape) {
    case "box":
      return new THREE.BoxGeometry(s[0], s[1], s[2]);
    case "cyl":
      return new THREE.CylinderGeometry(s[0], s[1], s[2], part.segments ?? SEGMENTS);
    case "cone":
      return new THREE.ConeGeometry(s[0], s[1], part.segments ?? 7);
    case "sphere":
      return new THREE.IcosahedronGeometry(s[0], part.detail ?? 1);
    case "ceil": // [w, d] plane facing down: seen from inside, invisible from above
      return new THREE.PlaneGeometry(s[0], s[1]).rotateX(Math.PI / 2);
    default:
      throw new Error(`Unknown prop shape: ${part.shape}`);
  }
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _e = new THREE.Euler();
const Y = new THREE.Vector3(0, 1, 0);

/** Matrix for a part inside a prop placed at {x,y,z,rotY,scale}. */
function partMatrix(part, place) {
  const local = new THREE.Matrix4().compose(
    _p.set(part.at?.[0] ?? 0, part.at?.[1] ?? 0, part.at?.[2] ?? 0),
    _q.setFromEuler(_e.set(part.rotX ?? 0, part.rotY ?? 0, part.rotZ ?? 0)),
    _s.set(1, part.scaleY ?? 1, 1), // scaleY: squash (tree canopy clusters)
  );
  const world = new THREE.Matrix4().compose(
    _p.set(place.x ?? 0, place.y ?? 0, place.z ?? 0),
    _q.setFromAxisAngle(Y, place.rotY ?? 0),
    _s.setScalar(place.scale ?? 1),
  );
  return world.multiply(local);
}

/** Collects one-off props, then builds one merged mesh per material. */
export class StaticBatch {
  constructor() {
    this.buckets = new Map(); // materialKey → { spec, geoms[], shadow }
  }

  /** place.look overrides every part's look (e.g. a whole prop in one paint). */
  add(prefab, place = {}) {
    for (const part of prefab) {
      const g = partGeometry(part);
      g.applyMatrix4(partMatrix(part, place));
      setWorldUVs(g);
      const spec = partLook(part, place.look);
      const shadow = castsShadow(spec);
      const key = materialKey(spec);
      if (!this.buckets.has(key)) this.buckets.set(key, { spec, geoms: [], shadow });
      this.buckets.get(key).geoms.push(g);
    }
    return this;
  }

  /** Add an already-built geometry (world space) with a look. */
  addGeometry(geometry, spec) {
    setWorldUVs(geometry);
    const key = materialKey(spec);
    if (!this.buckets.has(key)) this.buckets.set(key, { spec, geoms: [], shadow: castsShadow(spec) });
    this.buckets.get(key).geoms.push(geometry);
    return this;
  }

  /** @returns {THREE.Group} */
  build({ castShadow = true, receiveShadow = true } = {}) {
    const group = new THREE.Group();
    for (const { spec, geoms, shadow } of this.buckets.values()) {
      // mergeGeometries needs all-indexed or all-non-indexed input.
      const list = geoms.some((g) => !g.index) ? geoms.map((g) => (g.index ? g.toNonIndexed() : g)) : geoms;
      const merged = mergeGeometries(list, false);
      new Set([...geoms, ...list]).forEach((g) => g.dispose());
      const mesh = new THREE.Mesh(merged, makeMaterial(spec));
      mesh.castShadow = castShadow && shadow;
      mesh.receiveShadow = receiveShadow;
      group.add(mesh);
    }
    this.buckets.clear();
    return group;
  }
}

/** Does a look cast shadows? Glass, lights, signs and see-through parts do not. */
export const castsShadow = (spec) => !(spec.opacity < 1) && !spec.flat && spec.emissive === undefined && spec.env === undefined;

/**
 * Repeated prop. Parts that share a material are merged, so a prefab
 * costs one InstancedMesh (one draw call) per material, not per part.
 * place.color tints parts that have `tint: true` (per-instance colour).
 * merge: false keeps one InstancedMesh per part, in prefab order (for
 * callers that move parts separately).
 * @returns {THREE.Group}
 */
export function addInstanced(prefab, places, { castShadow = true, merge = true } = {}) {
  const group = new THREE.Group();
  if (!places.length) return group;
  const groups = new Map(); // key → { spec, tint, geoms[] }
  prefab.forEach((part, i) => {
    const spec = partLook(part, part.tint ? { color: 0xffffff } : {});
    const key = merge ? `${materialKey(spec)}|${Boolean(part.tint)}` : `part-${i}`;
    const g = partGeometry(part);
    g.applyMatrix4(partMatrix(part, {}));
    setWorldUVs(g);
    if (!groups.has(key)) groups.set(key, { spec, tint: part.tint ? part.color : null, geoms: [] });
    groups.get(key).geoms.push(g);
  });
  for (const { spec, tint, geoms } of groups.values()) {
    const list = geoms.some((g) => !g.index) ? geoms.map((g) => (g.index ? g.toNonIndexed() : g)) : geoms;
    const geometry = list.length === 1 ? list[0] : mergeGeometries(list, false);
    if (list.length > 1) new Set([...geoms, ...list]).forEach((g) => g.dispose());
    const mesh = new THREE.InstancedMesh(geometry, makeMaterial(spec), places.length);
    places.forEach((place, i) => {
      mesh.setMatrixAt(i, partMatrix({}, place));
      if (tint !== null) mesh.setColorAt(i, new THREE.Color(place.color ?? tint));
    });
    mesh.castShadow = castShadow && castsShadow(spec);
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  return group;
}

/** Canvas-text sprite, e.g. building names and lock signs. */
export function makeLabel(text, { bg = "rgba(15, 23, 42, 0.85)", fg = "#f8fafc", height = 0.9 } = {}) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const font = "600 44px system-ui, sans-serif";
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width) + 48;
  canvas.width = w;
  canvas.height = 72;
  ctx.font = font;
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(0, 0, w, 72, 16);
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.textBaseline = "middle";
  ctx.fillText(text, 24, 38);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false }));
  sprite.scale.set((w / 72) * height, height, 1);
  return sprite;
}

/** Free GPU memory held by everything under root. */
export function disposeTree(root) {
  root.traverse((o) => {
    o.geometry?.dispose?.();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      for (const v of Object.values(m)) if (v?.isTexture) v.dispose();
      m.dispose();
    }
  });
}
