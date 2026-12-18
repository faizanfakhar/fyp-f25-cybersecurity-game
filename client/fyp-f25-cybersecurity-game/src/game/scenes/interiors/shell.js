// ============================================================
// shell.js — what makes a room read as a real room: textured
// floor, plaster walls with a wainscot and skirting, a ceiling
// with recessed light panels, framed daylight windows, a door
// frame and a lit EXIT sign. Pure: returns parts in room space
// (the scene merges them) plus light and sign specs. The walls
// and floor themselves (with colliders) stay in InteriorScene.
//
// Room space: centred on the origin, front wall (door) at +d/2.
// ============================================================

import { TEXTURE } from "../../render/textures";

/** Per-room materials and fittings. */
export const INTERIOR_STYLE = {
  home: { floor: TEXTURE.woodFloor, floorTint: 0xd9c2a5, wainscot: null, ceiling: 0xf6f2ea, light: 0xffe0b8, windows: 2, panel: "round" },
  mail: { floor: TEXTURE.floorTiles, floorTint: 0xe2ded8, wainscot: 0x2c4a7a, ceiling: 0xf1f3f5, light: 0xfff4e6, windows: 2, panel: "strip" },
  bank: { floor: TEXTURE.stoneTiles, floorTint: 0xf1ece4, wainscot: 0x5b3a23, ceiling: 0xfaf7f0, light: 0xffeccc, windows: 2, panel: "square" },
  office: { floor: TEXTURE.laminate, floorTint: 0xb7b3ad, wainscot: null, ceiling: 0xeef0f3, light: 0xf3f6ff, windows: 3, panel: "strip" },
  hospital: { floor: TEXTURE.whiteTiles, floorTint: 0xe9eef1, wainscot: 0x4f8f9a, ceiling: 0xfafcfd, light: 0xf5fbff, windows: 2, panel: "square" },
  plant: { floor: TEXTURE.concrete, floorTint: 0x9d978e, wall: TEXTURE.concrete, wainscot: 0xca8a04, ceiling: null, light: 0xfff1d6, windows: 0, panel: "highbay" },
};
const DEFAULT_STYLE = { floor: TEXTURE.floorTiles, floorTint: 0xdddddd, wainscot: null, ceiling: 0xf4f4f4, light: 0xfff4e6, windows: 2, panel: "square" };

export const styleFor = (id) => INTERIOR_STYLE[id] ?? DEFAULT_STYLE;

const box = (size, at, look, extra = {}) => ({ shape: "box", size, at, ...look, ...extra });
const FRAME = { color: 0xf2f0ea, rough: 0.5 };
const DOOR_FRAME = { color: 0x5b4636, rough: 0.6 };
const GLASS_DAY = { color: 0xcfe6f7, emissive: 0xbfe0ff, glow: 0.9, rough: 0.1 };
const PANEL = (light) => ({ color: 0xffffff, emissive: light, glow: 1.4 });

/**
 * @param {{ id: string, size: {w,d,h}, wall: number, trim?: number }} layout
 * @param {{ wallT: number, doorW: number }} dims
 * @returns {{ floorLook: object, wallLook: object, parts: object[], ceiling: object[],
 *   lights: { x, y, z, color }[], signs: { text, width, height, style, at, rotY }[] }}
 */
export function dressRoom(layout, { wallT = 0.3, doorW = 2.4 } = {}) {
  const { w, d, h } = layout.size;
  const st = styleFor(layout.id);
  const trim = layout.trim ?? 0x334155;
  const inX = w / 2 - wallT / 2; // inner face of a side wall
  const inZ = d / 2 - wallT / 2;
  const parts = [];
  const ceiling = [];
  const lights = [];
  const signs = [];

  // Skirting on every inner face (front split around the door).
  const skirt = { color: trim, rough: 0.6 };
  parts.push(
    box([w - wallT, 0.12, 0.03], [0, 0.06, -inZ + 0.015], skirt),
    box([0.03, 0.12, d - wallT], [-inX + 0.015, 0.06, 0], skirt),
    box([0.03, 0.12, d - wallT], [inX - 0.015, 0.06, 0], skirt),
  );
  // Wainscot: a painted / panelled lower band with a dado rail.
  if (st.wainscot !== null) {
    const look = { color: st.wainscot, rough: 0.7 };
    const H = 1.0;
    parts.push(
      box([w - wallT, H, 0.02], [0, H / 2, -inZ + 0.01], look),
      box([0.02, H, d - wallT], [-inX + 0.01, H / 2, 0], look),
      box([0.02, H, d - wallT], [inX - 0.01, H / 2, 0], look),
      box([w - wallT, 0.05, 0.05], [0, H, -inZ + 0.025], FRAME),
      box([0.05, 0.05, d - wallT], [-inX + 0.025, H, 0], FRAME),
      box([0.05, 0.05, d - wallT], [inX - 0.025, H, 0], FRAME),
    );
    const side = (w - wallT - doorW) / 2;
    for (const s of [-1, 1]) parts.push(box([side, H, 0.02], [s * (doorW / 2 + side / 2), H / 2, inZ - 0.01], look));
  }
  // Cornice where wall meets ceiling.
  if (st.ceiling !== null) {
    parts.push(
      box([w - wallT, 0.1, 0.1], [0, h - 0.05, -inZ + 0.05], FRAME),
      box([0.1, 0.1, d - wallT], [-inX + 0.05, h - 0.05, 0], FRAME),
      box([0.1, 0.1, d - wallT], [inX - 0.05, h - 0.05, 0], FRAME),
    );
  }

  // Windows on both side walls: frame, glowing daylight pane, mullion, sill.
  if (st.windows > 0) {
    const winW = 1.6;
    const winH = Math.min(1.5, h - 1.6);
    const sill = 1.05;
    const span = d - 3.2;
    for (let i = 0; i < st.windows; i++) {
      const z = -span / 2 + ((i + 0.5) * span) / st.windows;
      for (const s of [-1, 1]) {
        const x = s * (inX - 0.02);
        parts.push(
          { shape: "box", size: [0.02, winH, winW], at: [x, sill + winH / 2, z], ...GLASS_DAY },
          box([0.08, winH + 0.16, 0.08], [x - s * 0.02, sill + winH / 2, z - winW / 2 - 0.04], FRAME),
          box([0.08, winH + 0.16, 0.08], [x - s * 0.02, sill + winH / 2, z + winW / 2 + 0.04], FRAME),
          box([0.08, 0.08, winW + 0.16], [x - s * 0.02, sill + winH + 0.04, z], FRAME),
          box([0.06, 0.05, winW], [x - s * 0.02, sill + winH * 0.62, z], FRAME), // transom
          box([0.06, winH, 0.05], [x - s * 0.02, sill + winH / 2, z], FRAME), // mullion
          box([0.2, 0.05, winW + 0.3], [x - s * 0.08, sill - 0.03, z], FRAME), // sill
        );
      }
    }
  }

  // Door frame on the inside face, and a lit EXIT sign above it.
  parts.push(
    box([0.14, 2.7, 0.12], [-doorW / 2 - 0.07, 1.35, inZ - 0.06], DOOR_FRAME),
    box([0.14, 2.7, 0.12], [doorW / 2 + 0.07, 1.35, inZ - 0.06], DOOR_FRAME),
    box([doorW + 0.28, 0.14, 0.12], [0, 2.67, inZ - 0.06], DOOR_FRAME),
  );
  signs.push({ text: "EXIT ➜ Street", width: 1.1, height: 0.3, style: "exit", at: [0, Math.min(h - 0.35, 3.05), inZ - 0.1], rotY: Math.PI });

  // Ceiling with light fittings; the plant hall gets high-bay lamps instead.
  const cols = Math.max(2, Math.round(w / 5));
  const rows = Math.max(1, Math.round(d / 5));
  if (st.ceiling !== null) {
    // Faintly self-lit: stands in for light bounced off the floor (hemisphere
    // light alone paints a downward face in its dim ground colour).
    ceiling.push({ shape: "ceil", size: [w, d], at: [0, h - 0.001, 0], color: st.ceiling, emissive: st.ceiling, glow: 0.35, rough: 0.9 });
  }
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const x = -w / 2 + ((i + 0.5) * w) / cols;
      const z = -d / 2 + ((j + 0.5) * d) / rows;
      const y = h - 0.02;
      // Flush, face-down fittings: like the ceiling, invisible from above.
      const flush = (pw, pd) => ({ shape: "ceil", size: [pw, pd], at: [x, y, z], ...PANEL(st.light) });
      if (st.panel === "round") ceiling.push(flush(0.45, 0.45));
      else if (st.panel === "strip") ceiling.push(flush(0.25, 1.6));
      else if (st.panel === "square") ceiling.push(flush(0.6, 0.6));
      else if (st.panel === "highbay") {
        ceiling.push(
          { shape: "cyl", size: [0.02, 0.02, 1.5], at: [x, h - 0.75, z], color: 0x333333 },
          { shape: "cone", size: [0.32, 0.3], at: [x, h - 1.6, z], color: 0x4b5563, rough: 0.5, metal: 0.6 },
          { shape: "cyl", size: [0.24, 0.24, 0.02], at: [x, h - 1.76, z], ...PANEL(st.light) },
        );
      }
    }
  }
  // Two real lights (cheap) along the room's long axis.
  const ly = st.panel === "highbay" ? h - 2 : h - 0.4;
  for (const s of [-1, 1]) lights.push({ x: s * w * 0.25, y: ly, z: -d * 0.1, color: st.light });

  return {
    floorLook: { surface: st.floor, color: st.floorTint, rough: 0.6, uvScale: 1 },
    wallLook: st.wall
      ? { surface: st.wall, color: layout.wall, uvScale: 0.5, rough: 0.9 }
      : { surface: TEXTURE.wallPlaster, color: layout.wall, uvScale: 1.5, rough: 0.9, detailOnly: true }, // clean paint, plaster relief
    parts,
    ceiling,
    lights,
    signs,
  };
}
