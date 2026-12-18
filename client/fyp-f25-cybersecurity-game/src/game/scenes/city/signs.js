// ============================================================
// signs.js — shop and building signboards. Every sign in a scene
// is painted into ONE canvas atlas and merged into ONE mesh, so a
// street full of signs is a single draw call. Signs are slightly
// emissive (backlit boxes), readable in shade.
//
// packRows() is pure (tested): shelf-packs sign rectangles into
// an atlas of a fixed width.
// ============================================================

import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const PX_PER_M = 110;
const ATLAS_W = 2048;
const PAD = 4;

/** Colours per sign style: [panel, text, border]. */
export const SIGN_STYLES = {
  cafe: ["#2f2219", "#f6e7c8", "#c89b5c"],
  mail: ["#0f3d75", "#ffffff", "#f2b705"],
  bank: ["#0b3b2e", "#f4ead6", "#c9a85a"],
  corp: ["#0c1622", "#dbeafe", "#38bdf8"],
  hospital: ["#ffffff", "#c1121f", "#c1121f"],
  plant: ["#1f2933", "#f2b705", "#f2b705"],
  warning: ["#f2b705", "#111111", "#111111"],
  shop: null, // varied, picked from SHOP_PALETTE by the text
  door: ["#0f172a", "#e2e8f0", "#64748b"],
  locked: ["#7f1d1d", "#ffffff", "#fecaca"],
  exit: ["#0f7a3d", "#ffffff", "#0b5e2f"],
};
const SHOP_PALETTE = [
  ["#14532d", "#ecfdf5", "#86efac"],
  ["#7c2d12", "#fff7ed", "#fdba74"],
  ["#1e3a8a", "#eff6ff", "#93c5fd"],
  ["#831843", "#fdf2f8", "#f9a8d4"],
  ["#f8fafc", "#0f172a", "#334155"],
  ["#713f12", "#fefce8", "#fde047"],
];

const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
export const colorsFor = (style, text) => SIGN_STYLES[style] ?? SHOP_PALETTE[hash(text) % SHOP_PALETTE.length];

/**
 * Shelf packing. Pure.
 * @param {{ w: number, h: number }[]} rects pixel sizes
 * @param {number} width atlas width
 * @returns {{ places: { x: number, y: number }[], height: number }}
 */
export function packRows(rects, width = ATLAS_W) {
  const order = rects.map((r, i) => i).sort((a, b) => rects[b].h - rects[a].h);
  const places = Array.from({ length: rects.length });
  let x = 0;
  let y = 0;
  let rowH = 0;
  for (const i of order) {
    const { w, h } = rects[i];
    if (x + w > width) {
      x = 0;
      y += rowH + PAD;
      rowH = 0;
    }
    places[i] = { x, y };
    x += w + PAD;
    rowH = Math.max(rowH, h);
  }
  return { places, height: y + rowH };
}

export default class SignAtlas {
  constructor() {
    this.signs = []; // { text, width, height, style, matrix }
  }

  /**
   * @param {{ text: string, width: number, height: number, style: string }} sign metres
   * @param {THREE.Matrix4} matrix world placement of the sign's centre (facing +Z)
   */
  add(sign, matrix) {
    this.signs.push({ ...sign, matrix: matrix.clone() });
  }

  /** @returns {THREE.Mesh|null} */
  build(material = null) {
    if (!this.signs.length) return null;
    const rects = this.signs.map((s) => ({
      w: Math.min(ATLAS_W, Math.ceil(s.width * PX_PER_M)),
      h: Math.ceil(s.height * PX_PER_M),
    }));
    const { places, height } = packRows(rects);
    const canvas = document.createElement("canvas");
    canvas.width = ATLAS_W;
    canvas.height = THREE.MathUtils.ceilPowerOfTwo(Math.max(64, height));
    const ctx = canvas.getContext("2d");
    const geoms = [];
    this.signs.forEach((s, i) => {
      const { w, h } = rects[i];
      const { x, y } = places[i];
      paintSign(ctx, s, x, y, w, h);
      const g = new THREE.PlaneGeometry(s.width, s.height);
      const uv = g.getAttribute("uv");
      for (let k = 0; k < uv.count; k++) {
        uv.setXY(k, (x + uv.getX(k) * w) / canvas.width, 1 - (y + (1 - uv.getY(k)) * h) / canvas.height);
      }
      g.applyMatrix4(s.matrix);
      geoms.push(g);
    });
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const mat =
      material ??
      new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.6 });
    if (material) material.map = tex;
    const mesh = new THREE.Mesh(mergeGeometries(geoms, false), mat);
    geoms.forEach((g) => g.dispose());
    mesh.name = "signs";
    return mesh;
  }
}

function paintSign(ctx, s, x, y, w, h) {
  const [bg, fg, border] = colorsFor(s.style, s.text);
  const b = Math.max(3, Math.round(h * 0.07));
  ctx.fillStyle = border;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = bg;
  ctx.fillRect(x + b, y + b, w - 2 * b, h - 2 * b);
  let size = Math.round(h * 0.56);
  const weight = s.style === "cafe" ? "italic 700" : "700";
  const family = s.style === "cafe" || s.style === "bank" ? "Georgia, 'Times New Roman', serif" : "system-ui, 'Segoe UI', Arial, sans-serif";
  ctx.font = `${weight} ${size}px ${family}`;
  while (ctx.measureText(s.text).width > w - 4 * b - 8 && size > 10) {
    size -= 2;
    ctx.font = `${weight} ${size}px ${family}`;
  }
  ctx.fillStyle = fg;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(s.text, x + w / 2, y + h / 2 + size * 0.04);
}
