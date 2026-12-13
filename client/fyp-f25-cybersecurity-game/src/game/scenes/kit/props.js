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
// ============================================================

import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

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
    _s.set(1, 1, 1),
  );
  const world = new THREE.Matrix4().compose(
    _p.set(place.x ?? 0, place.y ?? 0, place.z ?? 0),
    _q.setFromAxisAngle(Y, place.rotY ?? 0),
    _s.setScalar(place.scale ?? 1),
  );
  return world.multiply(local);
}

function material(color, emissive) {
  return new THREE.MeshLambertMaterial({
    color,
    ...(emissive ? { emissive: new THREE.Color(emissive) } : {}),
  });
}

/** Collects one-off props, then builds one merged mesh per colour. */
export class StaticBatch {
  constructor() {
    this.buckets = new Map(); // key "color|emissive" → geometries[]
  }

  add(prefab, place = {}) {
    for (const part of prefab) {
      const g = partGeometry(part);
      g.applyMatrix4(partMatrix(part, place));
      // Merge needs identical attribute sets: drop uvs (flat colours only).
      g.deleteAttribute("uv");
      const key = `${part.color}|${part.emissive ?? ""}`;
      if (!this.buckets.has(key)) this.buckets.set(key, []);
      this.buckets.get(key).push(g);
    }
    return this;
  }

  /** @returns {THREE.Group} */
  build({ castShadow = true, receiveShadow = true } = {}) {
    const group = new THREE.Group();
    for (const [key, geoms] of this.buckets) {
      const [color, emissive] = key.split("|");
      const merged = mergeGeometries(geoms, false);
      geoms.forEach((g) => g.dispose());
      const mesh = new THREE.Mesh(merged, material(Number(color), emissive ? Number(emissive) : null));
      mesh.castShadow = castShadow;
      mesh.receiveShadow = receiveShadow;
      group.add(mesh);
    }
    this.buckets.clear();
    return group;
  }
}

/**
 * Repeated prop: one InstancedMesh per part.
 * place.color (optional) tints parts that have `tint: true`.
 * @returns {THREE.Group}
 */
export function addInstanced(prefab, places, { castShadow = true } = {}) {
  const group = new THREE.Group();
  if (!places.length) return group;
  for (const part of prefab) {
    const mesh = new THREE.InstancedMesh(
      partGeometry(part),
      material(part.tint ? 0xffffff : part.color, part.emissive),
      places.length,
    );
    places.forEach((place, i) => {
      mesh.setMatrixAt(i, partMatrix(part, place));
      if (part.tint) mesh.setColorAt(i, new THREE.Color(place.color ?? part.color));
    });
    mesh.castShadow = castShadow;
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
