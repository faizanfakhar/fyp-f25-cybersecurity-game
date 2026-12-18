// ============================================================
// environment.js — how the world is lit and graded.
//
//  - filmic tone mapping (ACES) and sRGB output on every scene
//  - outdoors: a physical sky (three's Sky shader) baked once into
//    a PMREM environment map. It is the background and, on PBR
//    quality, the ambient light and reflections
//  - indoors: three's RoomEnvironment as soft studio light
//
// Light intensities live in LIGHTING so the look is tuned in one place.
// ============================================================

import * as THREE from "three";
import { Sky } from "three/examples/jsm/objects/Sky.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/** Late-morning sun from the south-west; shadows fall north-east. */
export const SUN_DIRECTION = Object.freeze([-0.42, 0.78, 0.46]);

/**
 * Per setting and material tier. PBR scenes get most ambient light from
 * the environment map, so their hemisphere light is low; Lambert
 * scenes (low / phone) have no environment light and need more.
 */
export const LIGHTING = Object.freeze({
  outdoor: {
    pbr: { exposure: 0.62, hemi: 0.45, sun: 3.2, env: 1.0 },
    lambert: { exposure: 0.9, hemi: 1.9, sun: 2.4 },
    sunColor: 0xfff1dc,
    sky: 0xbfd6ea,
    ground: 0x6b5d4f,
    fog: 0xc9d6e2,
  },
  indoor: {
    pbr: { exposure: 0.95, hemi: 0.35, sun: 1.1, env: 0.75 },
    lambert: { exposure: 1.0, hemi: 1.8, sun: 1.0 },
    sunColor: 0xfff4e6,
    sky: 0xf3f1ec,
    ground: 0x7a6e62,
  },
});

/** Pure: the light set for a scene. */
export function lightingFor(indoor, pbr) {
  const set = indoor ? LIGHTING.indoor : LIGHTING.outdoor;
  return { ...set, ...(pbr ? set.pbr : set.lambert) };
}

export function setupRenderer(renderer, exposure) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = exposure;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
}

/**
 * Bake the sky into an environment map and use it as background.
 * @returns {() => void} dispose
 */
export function applySkyEnvironment(renderer, scene, { pbr }) {
  const sky = new Sky();
  sky.scale.setScalar(1000);
  const u = sky.material.uniforms;
  u.turbidity.value = 3.2;
  u.rayleigh.value = 1.1;
  u.mieCoefficient.value = 0.004;
  u.mieDirectionalG.value = 0.82;
  u.sunPosition.value.set(...SUN_DIRECTION);
  const envScene = new THREE.Scene();
  envScene.add(sky);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(envScene, 0, 1, 2000);
  pmrem.dispose();
  sky.geometry.dispose();
  sky.material.dispose();
  scene.background = target.texture;
  if (pbr) scene.environment = target.texture;
  return () => {
    if (scene.background === target.texture) scene.background = null;
    if (scene.environment === target.texture) scene.environment = null;
    target.dispose();
  };
}

/**
 * Soft studio light for interiors (PBR only; Lambert ignores it).
 * @returns {() => void} dispose
 */
export function applyRoomEnvironment(renderer, scene) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const target = pmrem.fromScene(room, 0.04);
  pmrem.dispose();
  room.traverse((o) => {
    o.geometry?.dispose();
    o.material?.dispose?.();
  });
  scene.environment = target.texture;
  return () => {
    if (scene.environment === target.texture) scene.environment = null;
    target.dispose();
  };
}
