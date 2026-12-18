// ============================================================
// textures.js — the CC0 surface textures in public/textures/
// (scripts/fetch-textures.mjs). surface(key) returns maps that are
// attached to a material once their image has loaded, so a missing
// or slow file just leaves the material's flat colour (the same
// fallback rule as the models).
// ============================================================

import * as THREE from "three";
import { resolveUrl } from "../assets/manifest";
import { repeatFor } from "./uv";

const BASE = import.meta.env.BASE_URL ?? "/";

/** Keys the game asks for (scripts/textures.config.mjs). */
export const TEXTURE = Object.freeze({
  asphalt: "asphalt",
  paving: "paving",
  grass: "grass",
  concrete: "concrete",
  plaster: "plaster",
  brick: "brick",
  sandstone: "sandstone",
  facadeTiles: "facade-tiles",
  corrugated: "corrugated",
  roof: "roof",
  woodFloor: "wood-floor",
  floorTiles: "floor-tiles",
  stoneTiles: "stone-tiles",
  laminate: "laminate",
  whiteTiles: "white-tiles",
  wallPlaster: "wall-plaster",
});

let manifest = { textures: {} };
let manifestPromise = null;
const images = new Map(); // url → Promise<HTMLImageElement | null>
const textures = new Map(); // "url|repeat" → THREE.Texture (one GPU upload per image and tiling)
let loader = null;
let maxAnisotropy = 4;

/** Fetch the manifest once; missing → flat colours only. */
export function loadTextureManifest() {
  manifestPromise ??= fetch(resolveUrl(BASE, "textures/manifest.json"))
    .then((res) => (res.ok ? res.json() : null))
    .catch(() => null)
    .then((json) => {
      manifest = json && typeof json.textures === "object" ? json : { textures: {} };
      return manifest;
    });
  return manifestPromise;
}

/** Called per renderer: anisotropic filtering keeps the road sharp at grazing angles. */
export function setMaxAnisotropy(n) {
  maxAnisotropy = Math.max(1, Math.min(8, n || 1));
}

function loadImage(url) {
  if (!images.has(url)) {
    loader ??= new THREE.ImageLoader();
    images.set(
      url,
      loader.loadAsync(resolveUrl(BASE, url)).catch((err) => {
        console.warn(`[textures] ${url} failed, using flat colour:`, err?.message ?? err);
        return null;
      }),
    );
  }
  return images.get(url);
}

/** Start loading every image of the given keys (BootScene / door fades). Never rejects. */
export function preloadTextures(keys = Object.values(TEXTURE)) {
  return loadTextureManifest().then(() =>
    Promise.all(keys.flatMap((k) => Object.values(manifest.textures[k]?.maps ?? {}).map(loadImage))),
  );
}

export const hasTexture = (key) => Boolean(manifest.textures[key]?.maps?.color);

/** Metres one tile of `key` covers (1 when unknown). */
export const tileSize = (key) => manifest.textures[key]?.size ?? 1;

function textureFor(url, img, repeat, colour) {
  const key = `${url}|${repeat.toFixed(4)}`;
  let tex = textures.get(key);
  if (!tex) {
    const shared = [...textures.values()].find((t) => t.image === img); // same image: share its Source
    tex = new THREE.Texture(img);
    if (shared) tex.source = shared.source;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat);
    tex.anisotropy = maxAnisotropy;
    if (colour) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    textures.set(key, tex);
  }
  return tex;
}

/**
 * Attach a surface's maps to a material as they load.
 * @param {THREE.Material} material
 * @param {string} key TEXTURE key
 * @param {{ uvScale?: number, normal?: boolean, rough?: boolean }} opts
 *   uvScale > 1 makes the pattern smaller (UVs are in metres)
 */
export function applySurface(material, key, { uvScale = 1, normal = true, rough = true, color = true } = {}) {
  const entry = manifest.textures[key];
  if (!entry) return material;
  const repeat = repeatFor(entry.size, 1 / uvScale);
  const slots = [
    ["map", color ? entry.maps.color : null, true],
    ["normalMap", normal ? entry.maps.normal : null, false],
    ["roughnessMap", rough ? entry.maps.rough : null, false],
  ];
  for (const [slot, url, colour] of slots) {
    if (!url || !(slot in material)) continue;
    loadImage(url).then((img) => {
      if (!img) return;
      material[slot] = textureFor(url, img, repeat, colour);
      material.needsUpdate = true;
    });
  }
  return material;
}

/** Tests only. */
export function __setTextureManifest(json) {
  manifest = json;
  manifestPromise = Promise.resolve(json);
}
