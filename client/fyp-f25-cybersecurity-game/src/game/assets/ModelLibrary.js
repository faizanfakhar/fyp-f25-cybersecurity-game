// ============================================================
// ModelLibrary.js — loads the optimised CC0 GLBs listed in
// public/models/manifest.json and hands scenes ready-to-place
// copies. Every getter returns null when a model is missing or
// failed to load: the caller then draws its placeholder prefab,
// so the game runs with or without public/models/.
//
// Loading is never done inside a scene's create(): BootScene
// preloads the street, and WorldScene.goTo() preloads the next
// scene's models during the fade-out (interiors load on entry).
// ============================================================

import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { resolveQuality, readDeviceCaps, cappedTextureSize } from "../engine/quality";
import { useSettingsStore } from "../store/settingsStore";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { modelEntry, normalizeManifest, resolveUrl } from "./manifest";
import { pbrEnabled } from "../render/materials";

const BASE = import.meta.env.BASE_URL ?? "/";

let manifest = normalizeManifest(null);
let manifestPromise = null;
const loaded = new Map(); // key → { scene, animations }
const pending = new Map(); // key → Promise
let loader = null;

/** Fetch the manifest once. A missing file means "placeholders only". */
export function loadManifest() {
  manifestPromise ??= fetch(resolveUrl(BASE, "models/manifest.json"))
    .then((res) => (res.ok ? res.json() : null))
    .catch(() => null)
    .then((json) => {
      manifest = normalizeManifest(json);
      return manifest;
    });
  return manifestPromise;
}

export const getManifest = () => manifest;
export const hasModel = (key) => Boolean(modelEntry(manifest, key));

/**
 * Load one model (cached). Scene teardown disposes the GPU copies of
 * cached geometry / materials / textures with the rest of the scene;
 * that keeps the CPU data, so the next scene uploads them again.
 * Resolves to null when the model is missing or broken.
 */
export function loadModel(key) {
  const entry = modelEntry(manifest, key);
  if (!entry) return Promise.resolve(null);
  if (loaded.has(key)) return Promise.resolve(loaded.get(key));
  if (!pending.has(key)) {
    loader ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const p = loader
      .loadAsync(resolveUrl(BASE, entry.url))
      .then((gltf) => {
        capTextures(gltf.scene, currentTextureCap());
        const model = { scene: flatten(gltf.scene), animations: gltf.animations };
        loaded.set(key, model);
        return model;
      })
      .catch((err) => {
        console.warn(`[models] ${key} failed to load, using the placeholder:`, err?.message ?? err);
        return null;
      })
      .finally(() => pending.delete(key));
    pending.set(key, p);
  }
  return pending.get(key);
}

/** The quality preset's texture cap when a model loads (phone: 256 px). */
function currentTextureCap() {
  try {
    return resolveQuality(useSettingsStore.getState().quality, readDeviceCaps()).maxTextureSize;
  } catch {
    return null;
  }
}

/**
 * Downscale a loaded model's textures to the cap, once, on the CPU
 * copy: cached models keep the smaller image for every later scene.
 */
function capTextures(root, maxSize) {
  if (!maxSize || typeof document === "undefined") return;
  const done = new Set();
  root.traverse((o) => {
    const materials = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of materials) {
      for (const key of ["map", "emissiveMap", "normalMap", "roughnessMap", "metalnessMap", "aoMap"]) {
        const tex = m[key];
        const img = tex?.image;
        if (!img || done.has(tex)) continue;
        done.add(tex);
        const size = cappedTextureSize(img.width, img.height, maxSize);
        if (!size) continue;
        const canvas = document.createElement("canvas");
        canvas.width = size.width;
        canvas.height = size.height;
        canvas.getContext("2d")?.drawImage(img, 0, 0, size.width, size.height);
        img.close?.(); // ImageBitmap: free the full-size copy
        tex.image = canvas;
        tex.needsUpdate = true;
      }
    }
  });
}

/** Load several; never rejects. */
export function preloadModels(keys = []) {
  return loadManifest().then(() => Promise.all([...new Set(keys)].map(loadModel)));
}

/** The loaded model, or null (not in the manifest, not loaded yet, or failed). */
export const getModel = (key) => loaded.get(key) ?? null;

/**
 * A placeable copy: origin on the floor, centred, front facing +Z, at
 * the size the manifest fitted it to. Skinned models get their own
 * skeleton; `object.userData.animations` holds the clips.
 * @returns {THREE.Group|null}
 */
export function cloneModel(key, { castShadow = true } = {}) {
  const model = getModel(key);
  const entry = modelEntry(manifest, key);
  if (!model || !entry) return null;
  const inner = entry.skinned ? cloneSkinned(model.scene) : model.scene.clone(true);
  inner.scale.setScalar(entry.scale);
  inner.position.fromArray(entry.offset);
  const pivot = new THREE.Group();
  pivot.rotation.y = entry.rotY;
  pivot.add(inner);
  const holder = new THREE.Group();
  holder.name = key;
  holder.add(pivot);
  holder.userData.animations = model.animations;
  holder.userData.clipSpeed = entry.clipSpeed;
  holder.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = castShadow;
      o.receiveShadow = true;
    }
  });
  return holder;
}

const _m = new THREE.Matrix4();
const _place = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const Y = new THREE.Vector3(0, 1, 0);
const _c = new THREE.Color();

/**
 * One InstancedMesh per mesh of the model, one instance per place
 * ({x, y?, z, rotY?, scale?}). Static models only.
 * @returns {THREE.Group|null}
 */
export function instancedModel(key, places, { castShadow = true } = {}) {
  const model = getModel(key);
  const entry = modelEntry(manifest, key);
  if (!model || !entry || entry.skinned) return null;
  const group = new THREE.Group();
  group.name = `${key}×${places.length}`;
  if (!places.length) return group;

  // Model space → fitted prop space (rotY, offset, scale), as cloneModel does.
  const fitted = new THREE.Matrix4()
    .makeRotationY(entry.rotY)
    .multiply(new THREE.Matrix4().makeTranslation(...entry.offset))
    .multiply(new THREE.Matrix4().makeScale(entry.scale, entry.scale, entry.scale));
  model.scene.updateMatrixWorld(true);

  model.scene.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const local = fitted.clone().multiply(mesh.matrixWorld);
    const paint = entry.paint && mesh.material?.name === entry.paint;
    const mat = paint ? mesh.material.clone() : mesh.material;
    if (paint) mat.color.set(0xffffff);
    const inst = new THREE.InstancedMesh(mesh.geometry, mat, places.length);
    places.forEach((place, i) => {
      _place.compose(
        _p.set(place.x ?? 0, place.y ?? 0, place.z ?? 0),
        _q.setFromAxisAngle(Y, place.rotY ?? 0),
        _s.setScalar(place.scale ?? 1),
      );
      inst.setMatrixAt(i, _m.multiplyMatrices(_place, local));
      if (paint) inst.setColorAt(i, _c.set(place.color ?? 0xd8d8d8));
    });
    inst.castShadow = castShadow;
    inst.receiveShadow = true;
    inst.computeBoundingSphere();
    group.add(inst);
  });
  return group;
}

/**
 * glTF models come with PBR materials. On medium / high they stay PBR
 * (lit by the environment map, slightly rougher so flat-shaded CC0
 * models do not look like plastic); on low / phone they are swapped
 * for Lambert, which is far cheaper. Once, at load.
 */
function flatten(root) {
  if (pbrEnabled()) {
    root.traverse((o) => {
      if (!o.isMesh) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (!m?.isMeshStandardMaterial) continue;
        m.roughness = Math.max(m.roughness, 0.55);
        m.metalness = Math.min(m.metalness, 0.3);
      }
    });
    return root;
  }
  const swapped = new Map();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const next = mats.map((m) => {
      if (!m?.isMeshStandardMaterial) return m;
      if (!swapped.has(m)) {
        swapped.set(
          m,
          new THREE.MeshLambertMaterial({
            name: m.name,
            color: m.color,
            map: m.map,
            emissive: m.emissive,
            emissiveMap: m.emissiveMap,
            transparent: m.transparent,
            opacity: m.opacity,
            alphaTest: m.alphaTest,
            side: m.side,
            vertexColors: m.vertexColors,
          }),
        );
        m.dispose();
      }
      return swapped.get(m);
    });
    o.material = Array.isArray(o.material) ? next : next[0];
  });
  return root;
}

/** Tests only. */
export function __resetModelLibrary() {
  manifest = normalizeManifest(null);
  manifestPromise = null;
  loaded.clear();
  pending.clear();
}
