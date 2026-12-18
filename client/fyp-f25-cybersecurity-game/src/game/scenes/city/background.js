// ============================================================
// background.js — the city beyond the walkable street: blocks
// behind the back lane and a ring of towers on the horizon. They
// are plain boxes with a painted window texture (one canvas, a few
// tints), so the whole background costs a handful of draw calls.
// ============================================================

import * as THREE from "three";
import { registerMaterial, pbrEnabled } from "../../render/materials";
import { PLASTER_TINTS } from "./facades";
import { backBlocks, skyline } from "./cityPlan";

/** One tile = 2 window bays × 2 floors = 6 m × 6.4 m. */
const TILE_W = 6;
const TILE_H = 6.4;

function facadeCanvas() {
  const W = 256;
  const H = 272;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#ffffff"; // tinted by the material colour
  ctx.fillRect(0, 0, W, H);
  // Subtle grime.
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.05})`;
    ctx.fillRect(Math.random() * W, Math.random() * H, 2 + Math.random() * 6, 2 + Math.random() * 6);
  }
  const px = W / TILE_W;
  for (let floor = 0; floor < 2; floor++) {
    // Floor ledge.
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    ctx.fillRect(0, H - (floor + 1) * (H / 2) + 2, W, 4);
    for (let bay = 0; bay < 2; bay++) {
      const x = (bay * 3 + 0.8) * px;
      const y = H - floor * (H / 2) - 2.4 * px;
      const w = 1.4 * px;
      const h = 1.5 * px;
      ctx.fillStyle = "#d9dcdf";
      ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
      const lit = Math.random() < 0.18;
      const g = ctx.createLinearGradient(x, y, x + w, y + h);
      g.addColorStop(0, lit ? "#e7cf9a" : "#3b4b5a");
      g.addColorStop(1, lit ? "#b99a62" : "#1d2731");
      ctx.fillStyle = g;
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = "rgba(0,0,0,0.25)";
      ctx.fillRect(x - 4, y + h + 3, w + 8, 4); // sill shadow
    }
  }
  return c;
}

/** Register `bg-0` … `bg-4` materials (one per plaster tint) and `bg-roof`. */
export function registerBackgroundMaterials() {
  const tex = new THREE.CanvasTexture(facadeCanvas());
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1 / TILE_W, 1 / TILE_H);
  tex.anisotropy = 4;
  const Mat = pbrEnabled() ? THREE.MeshStandardMaterial : THREE.MeshLambertMaterial;
  PLASTER_TINTS.forEach((tint, i) => {
    const color = new THREE.Color(tint).multiplyScalar(0.92);
    registerMaterial(`bg-${i}`, new Mat({ map: tex, color, ...(pbrEnabled() ? { roughness: 0.9 } : {}) }));
  });
  registerMaterial("bg-roof", new Mat({ color: 0x8f8a82, ...(pbrEnabled() ? { roughness: 0.95 } : {}) }));
}

const box = (size, at, look) => ({ shape: "box", size, at, ...look });

/** Background block and skyline parts (world space). `far` false skips the skyline (phone). */
export function backgroundParts({ far = true } = {}) {
  const parts = [];
  const add = (b) => {
    parts.push(box([b.width, b.height, b.depth], [b.x, b.height / 2, b.z], { custom: `bg-${b.tint}` }));
    parts.push(box([b.width + 0.3, 0.5, b.depth + 0.3], [b.x, b.height + 0.25, b.z], { custom: "bg-roof" }));
  };
  backBlocks().forEach(add);
  if (far) skyline().forEach(add);
  return parts;
}
