// ============================================================
// facades.js — turns a building footprint and a style into detailed
// low-poly architecture: textured walls, framed windows with glass,
// floor ledges, parapets, entrances, shopfronts, balconies and
// rooftop clutter (water tanks, AC units, solar panels).
//
// Everything is described in the building's LOCAL frame:
//   origin  front-wall centre at ground level
//   +X      along the façade, +Z out of the façade (towards the road)
//   body    from z = 0 back to z = -depth, y from 0 to height
// The caller places the result with { x, z: frontZ, rotY } (rotY = 0
// on the north side, π on the south side).
//
// buildFacade(spec) → { parts, signs, colliders }
//   parts      prop parts for StaticBatch (merged per material)
//   signs      { text, width, height, at, rotY, style } for the sign atlas
//   colliders  { x, y, z, w, h, d } local boxes (columns, kiosks…)
// ============================================================

import { TEXTURE } from "../../render/textures";
import { rng } from "./cityPlan";

// ── Looks ──────────────────────────────────────────────────────
export const PLASTER_TINTS = [0xeadcc1, 0xf2ede4, 0xe6c3a2, 0xdcd8cf, 0xeee0b2];
export const LOOK = {
  plaster: (tint = 0) => ({ surface: TEXTURE.wallPlaster, color: PLASTER_TINTS[tint % PLASTER_TINTS.length], uvScale: 0.6 }),
  brick: { surface: TEXTURE.brick, color: 0xf2e2d6, uvScale: 1 },
  sandstone: { surface: TEXTURE.sandstone, color: 0xf4ead6, uvScale: 0.7 },
  facadeTiles: { surface: TEXTURE.facadeTiles, color: 0xd8dde2, uvScale: 1 },
  corrugated: { surface: TEXTURE.corrugated, color: 0xc9d0d6, rough: 0.55, metal: 0.4 },
  concrete: { surface: TEXTURE.concrete, color: 0xc9c4bb },
  darkConcrete: { surface: TEXTURE.concrete, color: 0x8d8880 },
  roof: { surface: TEXTURE.concrete, color: 0xb9b3a8, uvScale: 0.5 },
  trim: { color: 0xf1ede6, rough: 0.7 },
  darkTrim: { color: 0x34383e, rough: 0.6 },
  frame: { color: 0xd5d8db, rough: 0.35, metal: 0.7 },
  darkFrame: { color: 0x25292e, rough: 0.4, metal: 0.6 },
  woodFrame: { color: 0x5b3a24, rough: 0.6 },
  glass: { color: 0x2c3a46, rough: 0.06, metal: 0.4, env: 1.6 },
  glassLit: { color: 0x4a4031, rough: 0.12, emissive: 0xffd9a3, glow: 0.45 },
  curtain: { color: 0x37526a, rough: 0.05, metal: 0.55, env: 1.8 },
  interior: { color: 0x15181c, rough: 0.9 },
  shopLit: { color: 0x2a2620, emissive: 0xffe2b8, glow: 0.5 },
  shutter: { surface: TEXTURE.corrugated, color: 0xa9b0b6, uvScale: 2.2, rough: 0.5, metal: 0.5 },
  railing: { color: 0x2f3338, rough: 0.5, metal: 0.6 },
  tank: { color: 0x1f2326, rough: 0.55 },
  tankWhite: { color: 0xe9e6df, rough: 0.5 },
  acUnit: { color: 0xe4e6e7, rough: 0.5 },
  grille: { color: 0x5a6066, rough: 0.5, metal: 0.5 },
  solar: { color: 0x1a2a44, rough: 0.2, metal: 0.6, env: 1.4 },
  metal: { color: 0x9aa1a8, rough: 0.4, metal: 0.8 },
  lamp: { color: 0xfff3d6, emissive: 0xffe6b0, glow: 1.4 },
  redCross: { color: 0xd71920, emissive: 0xd71920, glow: 0.9 },
  hazard: { color: 0xf2b705, rough: 0.6 },
  awningA: { color: 0x1f5f5b, rough: 0.8, doubleSided: true },
  awningB: { color: 0xece4d4, rough: 0.8, doubleSided: true },
};

const box = (size, at, look, extra = {}) => ({ shape: "box", size, at, ...look, ...extra });
const cyl = (size, at, look, extra = {}) => ({ shape: "cyl", size, at, ...look, ...extra });

/** Rotate (u, out) on a face into the building frame. Faces: front, right, left, back. */
const FACE_ROT = { front: 0, right: Math.PI / 2, left: -Math.PI / 2, back: Math.PI };
export function onFace(face, W, D, u, y, out) {
  switch (face) {
    case "right":
      return [W / 2 + out, y, -D / 2 - u];
    case "left":
      return [-W / 2 - out, y, -D / 2 + u];
    case "back":
      return [-u, y, -D - out];
    default:
      return [u, y, out];
  }
}

/** Move parts drawn in a face frame (x along the face, z outwards) onto that face. */
function toFace(parts, face, W, D) {
  return parts.map((p) => {
    const [u, y, out] = p.at;
    return { ...p, at: onFace(face, W, D, u, y, out), rotY: (p.rotY ?? 0) + FACE_ROT[face] };
  });
}

// ── Elements (face frame: x along the face, z out of the wall) ──

/** A framed window with glass and a sill. */
export function windowParts(x, y, w, h, { frame = LOOK.frame, lit = false, sill = LOOK.trim, grille = false, mullion = w > 1.6 } = {}) {
  const t = 0.07;
  const parts = [
    box([w, h, 0.04], [x, y, 0.02], lit ? LOOK.glassLit : LOOK.glass, { castShadow: false }),
    box([w + 2 * t, t, 0.12], [x, y + h / 2 + t / 2, 0.05], frame),
    box([w + 2 * t, t, 0.12], [x, y - h / 2 - t / 2, 0.05], frame),
    box([t, h, 0.12], [x - w / 2 - t / 2, y, 0.05], frame),
    box([t, h, 0.12], [x + w / 2 + t / 2, y, 0.05], frame),
    box([w + 0.3, 0.06, 0.2], [x, y - h / 2 - t - 0.03, 0.1], sill),
  ];
  if (mullion) parts.push(box([0.05, h, 0.08], [x, y, 0.05], frame));
  if (grille) {
    for (let i = 1; i < 5; i++) parts.push(box([0.025, h, 0.025], [x - w / 2 + (i * w) / 5, y, 0.14], LOOK.railing));
    parts.push(box([w, 0.025, 0.025], [x, y, 0.14], LOOK.railing));
  }
  return parts;
}

/** A wall-mounted split AC unit. */
const acUnit = (x, y) => [
  box([0.85, 0.55, 0.32], [x, y, 0.18], LOOK.acUnit),
  box([0.5, 0.42, 0.02], [x + 0.1, y, 0.345], LOOK.grille),
  box([0.06, 0.4, 0.3], [x - 0.3, y - 0.42, 0.18], LOOK.railing),
  box([0.06, 0.4, 0.3], [x + 0.3, y - 0.42, 0.18], LOOK.railing),
];

/** A balcony slab with a railing. */
function balcony(x, y, w) {
  const parts = [
    box([w, 0.16, 1.1], [x, y, 0.55], LOOK.concrete),
    box([w, 0.06, 0.06], [x, y + 1.0, 1.08], LOOK.railing),
    box([0.06, 0.06, 1.1], [x - w / 2, y + 1.0, 0.55], LOOK.railing),
    box([0.06, 0.06, 1.1], [x + w / 2, y + 1.0, 0.55], LOOK.railing),
  ];
  const bars = Math.round(w / 0.25);
  for (let i = 0; i <= bars; i++) parts.push(box([0.03, 0.92, 0.03], [x - w / 2 + (i * w) / bars, y + 0.54, 1.08], LOOK.railing));
  for (const s of [-1, 1]) {
    for (let i = 1; i < 4; i++) parts.push(box([0.03, 0.92, 0.03], [x + (s * w) / 2, y + 0.54, (i * 1.1) / 4], LOOK.railing));
  }
  return parts;
}

/** Glazed double door in a frame, with a canopy and two wall lamps. */
function entrance(w, h, { frame = LOOK.darkFrame, canopy = LOOK.darkTrim, canopyDepth = 1.4, lamps = true } = {}) {
  const parts = [
    // The body box is solid, so the doorway is layered in front of the wall:
    // a dark "room" panel, glass leaves, then the frame.
    box([w, h, 0.02], [0, h / 2, 0.015], LOOK.interior, { castShadow: false }),
    box([w / 2 - 0.04, h - 0.1, 0.03], [-w / 4, h / 2, 0.045], LOOK.glass, { castShadow: false }),
    box([w / 2 - 0.04, h - 0.1, 0.03], [w / 4, h / 2, 0.045], LOOK.glass, { castShadow: false }),
    box([0.12, h, 0.2], [-w / 2 - 0.06, h / 2, 0.1], frame),
    box([0.12, h, 0.2], [w / 2 + 0.06, h / 2, 0.1], frame),
    box([w + 0.24, 0.14, 0.2], [0, h + 0.07, 0.1], frame),
    box([0.06, h, 0.05], [0, h / 2, 0.075], frame),
    box([0.04, 0.6, 0.06], [-0.12, 1.05, 0.1], LOOK.metal), // handles
    box([0.04, 0.6, 0.06], [0.12, 1.05, 0.1], LOOK.metal),
    box([w + 1.6, 0.04, 1.6], [0, 0.02, 0.8], LOOK.darkConcrete), // landing
  ];
  if (canopy) parts.push(box([w + 1.4, 0.18, canopyDepth], [0, h + 0.45, canopyDepth / 2], canopy));
  if (lamps) {
    for (const s of [-1, 1]) {
      parts.push(box([0.14, 0.3, 0.14], [s * (w / 2 + 0.45), h - 0.35, 0.09], LOOK.darkFrame));
      parts.push(box([0.1, 0.18, 0.04], [s * (w / 2 + 0.45), h - 0.35, 0.17], LOOK.lamp, { castShadow: false }));
    }
  }
  return parts;
}

/** A shop bay: open shutter showing a lit interior, or closed shutter. */
function shopBay(x, w, h, { open = true, frame = LOOK.darkFrame } = {}) {
  const parts = [
    box([w + 0.1, 0.45, 0.3], [x, h + 0.2, 0.15], LOOK.metal), // shutter housing
    box([0.18, h + 0.4, 0.22], [x - w / 2 - 0.09, (h + 0.4) / 2, 0.08], LOOK.darkConcrete),
    box([0.18, h + 0.4, 0.22], [x + w / 2 + 0.09, (h + 0.4) / 2, 0.08], LOOK.darkConcrete),
  ];
  if (open) {
    parts.push(box([w, h, 0.02], [x, h / 2, 0.015], LOOK.shopLit, { castShadow: false }));
    parts.push(box([w, h * 0.3, 0.05], [x, h * 0.85, 0.05], LOOK.shutter)); // half-rolled shutter
    parts.push(box([w, 0.9, 0.06], [x, 0.45, 0.05], frame)); // counter front
  } else {
    parts.push(box([w, h, 0.06], [x, h / 2, 0.02], LOOK.shutter));
  }
  return parts;
}

/** Rooftop: a parapet, the roof surface and some clutter. */
function roof(W, D, H, r, { parapet = 0.9, look = LOOK.trim, tanks = 1, acs = 2, solar = 0, cabin = true } = {}) {
  const t = 0.22;
  const parts = [
    box([W - 0.3, 0.05, D - 0.3], [0, H + 0.025, -D / 2], LOOK.roof, { castShadow: false }),
    box([W + 0.12, parapet, t], [0, H + parapet / 2, -t / 2 + 0.06], look),
    box([W + 0.12, parapet, t], [0, H + parapet / 2, -D + t / 2 - 0.06], look),
    box([t, parapet, D], [-W / 2 + t / 2 - 0.06, H + parapet / 2, -D / 2], look),
    box([t, parapet, D], [W / 2 - t / 2 + 0.06, H + parapet / 2, -D / 2], look),
    box([W + 0.3, 0.12, t + 0.12], [0, H + parapet + 0.06, -t / 2 + 0.06], LOOK.darkTrim), // coping
  ];
  const spot = (margin = 1.6) => [(r() - 0.5) * (W - 2 * margin), -margin - r() * (D - 2 * margin)];
  if (cabin && W > 9) {
    const [cx, cz] = [W / 2 - 2.2, -D + 2.4];
    parts.push(box([3, 2.6, 3.2], [cx, H + 1.3, cz], LOOK.plaster(1)), box([1, 2, 0.06], [cx, H + 1, cz + 1.62], LOOK.woodFrame));
  }
  for (let i = 0; i < tanks; i++) {
    const [x, z] = spot(1.4);
    const white = r() < 0.4;
    parts.push(
      box([1.4, 0.9, 1.4], [x, H + 0.45, z], LOOK.metal),
      cyl([0.62, 0.62, 1.2], [x, H + 1.5, z], white ? LOOK.tankWhite : LOOK.tank, { segments: 14 }),
      cyl([0.3, 0.62, 0.22], [x, H + 2.21, z], white ? LOOK.tankWhite : LOOK.tank, { segments: 14 }),
    );
  }
  for (let i = 0; i < acs; i++) {
    const [x, z] = spot(1.2);
    parts.push(box([0.95, 0.75, 0.42], [x, H + 0.38, z], LOOK.acUnit), box([0.6, 0.55, 0.02], [x, H + 0.4, z + 0.22], LOOK.grille));
  }
  for (let i = 0; i < solar; i++) {
    const x = -W / 2 + 2 + i * 2.1;
    if (x > W / 2 - 2) break;
    parts.push(box([1.9, 0.05, 1.1], [x, H + 0.75, -D / 2], LOOK.solar, { rotX: -0.4 }));
    parts.push(box([0.06, 0.7, 0.06], [x, H + 0.35, -D / 2 - 0.35], LOOK.metal));
  }
  return parts;
}

/** Windows on a face, in a grid, skipping a door zone on the ground floor. */
function windowGrid(face, W, D, { floors, floorH, faceWidth, winW = 1.4, winH = 1.5, spacing = 3.2, startFloor = 1, skip = null, opts = {}, r }) {
  const parts = [];
  const cols = Math.max(1, Math.floor((faceWidth - 1) / spacing));
  for (let f = startFloor; f < floors; f++) {
    for (let i = 0; i < cols; i++) {
      const u = -faceWidth / 2 + (i + 0.5) * (faceWidth / cols);
      if (skip && f === 0 && Math.abs(u) < skip) continue;
      const y = f * floorH + floorH * 0.55;
      parts.push(...toFace(windowParts(u, y, winW, winH, { lit: r() < 0.12, ...opts }), face, W, D));
    }
  }
  return parts;
}

/** Horizontal ledge bands at each floor line. */
function ledges(face, W, D, faceWidth, floors, floorH, look = LOOK.trim) {
  const parts = [];
  for (let f = 1; f < floors; f++) parts.push(box([faceWidth + 0.1, 0.16, 0.2], [0, f * floorH, 0.08], look));
  return toFace(parts, face, W, D);
}

const plinth = (W, D, look = LOOK.darkConcrete, h = 0.5) => [
  box([W + 0.12, h, 0.12], [0, h / 2, 0.04], look),
  ...toFace([box([D + 0.1, h, 0.12], [0, h / 2, 0.04], look)], "left", W, D),
  ...toFace([box([D + 0.1, h, 0.12], [0, h / 2, 0.04], look)], "right", W, D),
];

const sign = (text, width, height, at, style) => ({ text, width, height, at, rotY: 0, style });

// ── Styles ─────────────────────────────────────────────────────

/** Wall material of the body box itself, per style (StaticBatch look for the collider mesh). */
export function bodyLook(style, tint = 0) {
  switch (style) {
    case "cafe":
      return LOOK.brick;
    case "bank":
      return LOOK.sandstone;
    case "tower":
      return LOOK.facadeTiles;
    case "civic":
    case "office-low":
      return LOOK.facadeTiles;
    case "industrial":
      return LOOK.corrugated;
    case "hospital":
      return LOOK.plaster(1);
    default:
      return LOOK.plaster(tint);
  }
}

/**
 * @param {{ style: string, width: number, depth: number, height: number,
 *   floors?: number, floorH?: number, tint?: number, seed?: number,
 *   door?: boolean, name?: string, sign?: string|null }} b
 */
export function buildFacade(b) {
  const r = rng(b.seed ?? Math.round(b.width * 131 + b.height * 17));
  const W = b.width;
  const D = b.depth;
  const H = b.height;
  const out = { parts: [], signs: [], colliders: [] };
  const add = (...p) => out.parts.push(...p);
  const STYLE = STYLES[b.style] ?? STYLES.shophouse;
  STYLE({ ...b, W, D, H, r, add, out });
  return out;
}

const STYLES = {
  // Home: a 3-storey family house with balconies and grilled windows.
  house({ W, D, H, r, add, tint = 0 }) {
    const floorH = 3;
    const floors = Math.max(2, Math.floor((H - 0.5) / floorH));
    add(...plinth(W, D, LOOK.darkConcrete, 0.6));
    add(...entrance(1.5, 2.4, { frame: LOOK.woodFrame, canopy: LOOK.concrete, canopyDepth: 1.2 }));
    add(...ledges("front", W, D, W, floors, floorH));
    // Ground floor: a window either side of the door.
    for (const s of [-1, 1]) add(...windowParts(s * (W / 2 - 2.4), 1.7, 1.6, 1.4, { grille: true, lit: r() < 0.3 }));
    for (let f = 1; f < floors; f++) {
      add(...balcony(0, f * floorH + 0.08, 4.2));
      add(...windowParts(0, f * floorH + 1.35, 1.6, 2.2, { mullion: true, frame: LOOK.frame }));
      for (const s of [-1, 1]) {
        add(...windowParts(s * (W / 2 - 2.4), f * floorH + 1.55, 1.4, 1.4, { grille: true, lit: r() < 0.2 }));
        if (r() < 0.6) add(...acUnit(s * (W / 2 - 1.0), f * floorH + 2.3));
      }
    }
    add(...windowGrid("left", W, D, { floors, floorH, faceWidth: D, startFloor: 0, opts: { grille: true }, r }));
    add(...windowGrid("right", W, D, { floors, floorH, faceWidth: D, startFloor: 1, r }));
    add(...roof(W, D, H, r, { tanks: 2, acs: 2, solar: 2, look: LOOK.plaster(tint) }));
  },

  // Daily Grind Café: brick shopfront, striped awning, flat above.
  cafe({ W, D, H, r, add, out, name }) {
    const floorH = 3.6;
    add(...plinth(W, D, LOOK.darkConcrete, 0.35));
    add(...entrance(2.2, 2.6, { frame: LOOK.woodFrame, canopy: null, lamps: false }));
    // Shopfront glazing either side of the door.
    for (const s of [-1, 1]) {
      const cx = s * (W / 4 + 0.6);
      const w = W / 2 - 2.6;
      add(box([w, 2.2, 0.02], [cx, 1.65, 0.015], LOOK.shopLit, { castShadow: false }));
      add(box([w, 2.2, 0.03], [cx, 1.65, 0.045], LOOK.glass, { castShadow: false, opacity: 0.55 }));
      for (let i = 0; i <= 3; i++) add(box([0.09, 2.4, 0.16], [cx - w / 2 + (i * w) / 3, 1.65, 0.09], LOOK.woodFrame));
      add(box([w, 0.1, 0.16], [cx, 2.8, 0.09], LOOK.woodFrame), box([w, 0.35, 0.18], [cx, 0.42, 0.1], LOOK.woodFrame));
    }
    // Striped awning along the whole front (fabric strips, slightly sloped).
    const strips = Math.round(W / 0.8);
    for (let i = 0; i < strips; i++) {
      add(box([W / strips, 0.04, 1.8], [-W / 2 + (i + 0.5) * (W / strips), 3.35, 0.9], i % 2 ? LOOK.awningA : LOOK.awningB, { rotX: 0.28 }));
    }
    add(box([W, 0.28, 0.04], [0, 3.02, 1.76], LOOK.awningA));
    out.signs.push(sign(name ?? "Daily Grind Café", 6.5, 0.9, [0, 4.05, 0.08], "cafe"));
    add(...windowGrid("front", W, D, { floors: 2, floorH, faceWidth: W, startFloor: 1, winW: 1.3, winH: 1.6, opts: { frame: LOOK.woodFrame }, r }));
    add(...windowGrid("left", W, D, { floors: 2, floorH, faceWidth: D, startFloor: 1, winW: 1.3, opts: { frame: LOOK.woodFrame }, r }));
    add(...windowGrid("right", W, D, { floors: 2, floorH, faceWidth: D, startFloor: 1, winW: 1.3, opts: { frame: LOOK.woodFrame }, r }));
    add(...roof(W, D, H, r, { tanks: 1, acs: 3, look: LOOK.brick, parapet: 0.8 }));
  },

  // Mail Centre: civic block with window bands and a loading bay.
  civic({ W, D, H, r, add, out, name }) {
    const floorH = 3.4;
    const floors = Math.floor(H / floorH);
    add(...plinth(W, D, LOOK.darkConcrete, 0.6));
    add(box([W - 0.6, floorH - 0.2, 0.1], [0, floorH / 2 + 0.1, 0.03], LOOK.concrete)); // ground-floor band
    add(...entrance(2.4, 2.8, { canopyDepth: 2 }));
    // Loading bay with a roller shutter on the right.
    add(box([4.2, 3.4, 0.08], [W / 2 - 3.2, 1.7, 0.04], LOOK.shutter), box([4.6, 0.3, 0.4], [W / 2 - 3.2, 3.55, 0.2], LOOK.metal));
    for (let i = 0; i < 5; i++) add(box([0.42, 0.08, 0.06], [W / 2 - 4.9 + i * 0.85, 0.12, 0.1], LOOK.hazard));
    add(box([2.2, 1.5, 0.08], [-W / 2 + 3, 1.7, 0.02], LOOK.glass), box([2.4, 0.1, 0.14], [-W / 2 + 3, 0.92, 0.07], LOOK.frame));
    for (let f = 1; f < floors; f++) {
      add(box([W - 1.6, 1.4, 0.04], [0, f * floorH + 1.6, 0.02], f % 2 ? LOOK.glass : LOOK.glassLit, { castShadow: false }));
      add(box([W - 1.4, 0.1, 0.16], [0, f * floorH + 0.85, 0.06], LOOK.frame), box([W - 1.4, 0.1, 0.16], [0, f * floorH + 2.35, 0.06], LOOK.frame));
      for (let i = 0; i <= Math.floor((W - 1.6) / 1.8); i++) add(box([0.07, 1.4, 0.12], [-(W - 1.6) / 2 + i * 1.8, f * floorH + 1.6, 0.05], LOOK.frame));
    }
    add(...ledges("front", W, D, W, floors, floorH, LOOK.concrete));
    add(...windowGrid("left", W, D, { floors, floorH, faceWidth: D, startFloor: 1, r }));
    add(...windowGrid("right", W, D, { floors, floorH, faceWidth: D, startFloor: 1, r }));
    out.signs.push(sign(name ?? "Mail Centre", 6, 1, [0, 3.85, 0.12], "mail"));
    add(...roof(W, D, H, r, { tanks: 1, acs: 4, solar: 4, look: LOOK.concrete }));
  },

  // SecureBank: stone cladding, columns and a portico.
  bank({ W, D, H, r, add, out, name }) {
    const floorH = 4.6;
    const floors = Math.floor(H / floorH);
    add(...plinth(W, D, LOOK.darkConcrete, 0.7));
    add(...entrance(2.4, 3.2, { canopy: null }));
    for (const x of [-4.6, -2.6, 2.6]) {
      add(cyl([0.3, 0.34, 5.4], [x, 2.7, 1.0], LOOK.sandstone, { segments: 14 }), box([0.8, 0.25, 0.8], [x, 0.12, 1.0], LOOK.sandstone));
      out.colliders.push({ x, y: 2.7, z: 1.0, w: 0.7, h: 5.4, d: 0.7 });
    }
    // The right-hand column becomes a pilaster: the ATM stands there.
    add(box([0.7, 5.4, 0.5], [4.6, 2.7, 0.25], LOOK.sandstone));
    add(box([11.6, 0.9, 1.7], [0, 5.85, 0.7], LOOK.sandstone), box([12, 0.2, 1.9], [0, 6.38, 0.75], LOOK.trim));
    out.signs.push(sign(name ?? "SecureBank", 5.4, 0.75, [0, 5.85, 1.56], "bank"));
    // Tall windows on the upper floors, smaller beside the portico.
    for (const s of [-1, 1]) add(...windowParts(s * (W / 2 - 1.6), 2.3, 1.3, 2.6, { frame: LOOK.darkFrame, mullion: true }));
    add(...windowGrid("front", W, D, { floors, floorH, faceWidth: W, startFloor: 1, winW: 1.3, winH: 2.8, spacing: 2.4, opts: { frame: LOOK.darkFrame, mullion: true }, r }));
    add(...ledges("front", W, D, W, floors, floorH, LOOK.trim));
    add(...windowGrid("left", W, D, { floors, floorH, faceWidth: D, startFloor: 0, winW: 1.3, winH: 2.6, spacing: 2.6, opts: { frame: LOOK.darkFrame }, r }));
    add(...windowGrid("right", W, D, { floors, floorH, faceWidth: D, startFloor: 0, winW: 1.3, winH: 2.6, spacing: 2.6, opts: { frame: LOOK.darkFrame }, r }));
    add(...roof(W, D, H, r, { tanks: 0, acs: 4, look: LOOK.sandstone, parapet: 1.1 }));
  },

  // Nexus Corp: a glass curtain-wall tower.
  tower({ W, D, H, add, out, name, r }) {
    const lobbyH = 4.6;
    const floorH = 3.6;
    add(...plinth(W, D, LOOK.darkConcrete, 0.3));
    add(...entrance(2.4, 3.0, { canopy: LOOK.darkFrame, canopyDepth: 2.6, frame: LOOK.darkFrame }));
    // Double-height lobby glazing.
    for (const s of [-1, 1]) {
      const cx = s * (W / 4 + 0.9);
      const w = W / 2 - 3;
      add(box([w, lobbyH - 0.6, 0.02], [cx, lobbyH / 2, 0.015], LOOK.shopLit, { castShadow: false }));
      add(box([w, lobbyH - 0.6, 0.03], [cx, lobbyH / 2, 0.045], LOOK.curtain, { castShadow: false, opacity: 0.6 }));
      for (let i = 0; i <= 4; i++) add(box([0.1, lobbyH - 0.4, 0.2], [cx - w / 2 + (i * w) / 4, lobbyH / 2, 0.1], LOOK.darkFrame));
    }
    // Curtain wall on the front and both sides above the lobby.
    for (const [face, fw] of [["front", W], ["left", D], ["right", D]]) {
      const parts = [box([fw - 0.6, H - lobbyH - 0.4, 0.06], [0, (H + lobbyH) / 2, 0.04], LOOK.curtain, { castShadow: false })];
      const cols = Math.round((fw - 0.6) / 1.5);
      for (let i = 0; i <= cols; i++) parts.push(box([0.08, H - lobbyH - 0.4, 0.16], [-(fw - 0.6) / 2 + (i * (fw - 0.6)) / cols, (H + lobbyH) / 2, 0.08], LOOK.metal));
      for (let y = lobbyH; y < H - 0.5; y += floorH) parts.push(box([fw - 0.5, 0.35, 0.18], [0, y, 0.09], LOOK.darkFrame));
      // A few lit floors.
      for (let y = lobbyH + floorH; y < H - floorH; y += floorH) if (r() < 0.25) parts.push(box([fw - 0.8, floorH - 0.6, 0.02], [0, y + floorH / 2, 0.075], LOOK.glassLit, { castShadow: false }));
      add(...toFace(parts, face, W, D));
    }
    out.signs.push(sign(name ?? "Nexus Corp", 7.5, 1.2, [0, H - 1.4, 0.22], "corp"));
    add(box([W - 6, 3, D - 6], [0, H + 1.5, -D / 2], LOOK.facadeTiles), box([0.12, 6, 0.12], [W / 2 - 4, H + 4, -D / 2], LOOK.metal));
    add(...roof(W, D, H, r, { tanks: 0, acs: 5, cabin: false, look: LOOK.darkFrame, parapet: 1.2 }));
  },

  // City Hospital: white render, window ribbons, red cross.
  hospital({ W, D, H, r, add, out, name }) {
    const floorH = 3.6;
    const floors = Math.floor(H / floorH);
    add(...plinth(W, D, LOOK.facadeTiles, 0.8));
    add(...entrance(2.6, 3.0, { canopy: null }));
    // Wide entrance canopy on two columns.
    add(box([9, 0.3, 3.4], [0, 3.6, 1.6], LOOK.trim));
    for (const s of [-1, 1]) {
      add(cyl([0.18, 0.18, 3.5], [s * 4.1, 1.75, 3.0], LOOK.metal, { segments: 10 }));
      out.colliders.push({ x: s * 4.1, y: 1.75, z: 3.0, w: 0.4, h: 3.5, d: 0.4 });
    }
    for (let f = 0; f < floors; f++) {
      const y = f * floorH + 1.9;
      for (const s of [-1, 1]) {
        if (f === 0) {
          add(box([W / 2 - 4.2, 1.6, 0.04], [s * (W / 4 + 1.6), y, 0.02], LOOK.glass, { castShadow: false }));
          continue;
        }
        add(box([W / 2 - 1.6, 1.5, 0.04], [s * (W / 4 + 0.2), y, 0.02], r() < 0.3 ? LOOK.glassLit : LOOK.glass, { castShadow: false }));
      }
      if (f > 0) {
        add(box([W - 1.6, 0.12, 0.5], [0, y + 1.0, 0.25], LOOK.trim)); // sunshade
        add(box([W - 1.6, 0.1, 0.2], [0, y - 0.8, 0.08], LOOK.frame));
      }
    }
    // Red cross + name, above the canopy.
    add(box([2.2, 0.6, 0.15], [0, H - 2.6, 0.1], LOOK.redCross), box([0.6, 2.2, 0.15], [0, H - 2.6, 0.1], LOOK.redCross));
    out.signs.push(sign(name ?? "City Hospital", 6.5, 0.9, [0, 4.45, 0.16], "hospital"));
    add(...windowGrid("left", W, D, { floors, floorH, faceWidth: D, startFloor: 0, winW: 2, winH: 1.5, r }));
    add(...windowGrid("right", W, D, { floors, floorH, faceWidth: D, startFloor: 0, winW: 2, winH: 1.5, r }));
    add(...roof(W, D, H, r, { tanks: 2, acs: 6, look: LOOK.trim }));
  },

  // Power Plant: corrugated industrial hall, stacks behind.
  industrial({ W, D, H, r, add, out, name }) {
    add(box([W + 0.1, 1.4, 0.16], [0, 0.7, 0.06], LOOK.concrete));
    add(...toFace([box([D, 1.4, 0.16], [0, 0.7, 0.06], LOOK.concrete)], "left", W, D));
    add(...toFace([box([D, 1.4, 0.16], [0, 0.7, 0.06], LOOK.concrete)], "right", W, D));
    add(...entrance(2.4, 2.8, { canopy: LOOK.metal, frame: LOOK.darkFrame }));
    // Hazard frame around the door and a big roller door to the left.
    add(box([3.4, 0.2, 0.08], [0, 3.05, 0.1], LOOK.hazard), box([0.2, 3.0, 0.08], [-1.6, 1.5, 0.1], LOOK.hazard), box([0.2, 3.0, 0.08], [1.6, 1.5, 0.1], LOOK.hazard));
    add(box([6, 5.5, 0.1], [-W / 2 + 5, 2.75, 0.05], LOOK.shutter), box([6.4, 0.5, 0.5], [-W / 2 + 5, 5.75, 0.25], LOOK.metal));
    // High strip windows.
    for (const [face, fw] of [["front", W], ["left", D], ["right", D]]) {
      add(...toFace([box([fw - 3, 1.1, 0.04], [0, H - 2.4, 0.03], LOOK.glass, { castShadow: false }), box([fw - 2.8, 0.12, 0.2], [0, H - 3.0, 0.08], LOOK.metal)], face, W, D));
    }
    // Stacks and plant on the roof and behind.
    for (const [x, z, rad, h] of [[-W / 4, -D * 0.55, 1.3, 34], [W / 6, -D * 0.7, 1.1, 28]]) {
      add(cyl([rad * 0.85, rad, h], [x, h / 2, z], LOOK.concrete, { segments: 16 }));
      for (let k = 0; k < 2; k++) add(cyl([rad * 0.87, rad * 0.87, 1.2], [x, h - 1 - k * 2.4, z], k ? LOOK.trim : LOOK.redCross, { segments: 16 }));
    }
    for (let i = 0; i < 4; i++) add(box([2.2, 1.6, 1.4], [-W / 2 + 4 + i * 6.5, H + 0.8, -D / 3], LOOK.metal), box([1.6, 0.4, 1.6], [-W / 2 + 4 + i * 6.5, H + 1.8, -D / 3], LOOK.grille));
    for (let i = 0; i < 6; i++) add(box([0.9, 0.25, D - 2], [-W / 2 + 2.5 + i * 5, H + 0.12, -D / 2], LOOK.metal)); // roof ribs
    out.signs.push(sign(name ?? "City Power Plant", 7, 1, [0, 4.0, 0.12], "plant"));
    out.signs.push(sign("⚠ Authorised staff only", 3.2, 0.5, [3.6, 2.2, 0.12], "warning"));
    for (let i = 0; i < 3; i++) add(box([1.2, 1.8, 0.9], [W / 2 - 2 - i * 1.6, 0.9, -D - 0.6], LOOK.metal), box([1.3, 0.1, 1], [W / 2 - 2 - i * 1.6, 1.85, -D - 0.6], LOOK.grille)); // switchgear out back
    void r;
  },

  // Fillers: shop-house (shops below, flats above).
  shophouse({ W, D, H, r, add, out, sign: name, tint = 0 }) {
    const floorH = 3.2;
    const floors = Math.max(2, Math.round((H - 0.6) / floorH));
    const bays = Math.max(1, Math.round(W / 4.5));
    const bw = W / bays - 0.4;
    for (let i = 0; i < bays; i++) add(...shopBay(-W / 2 + (i + 0.5) * (W / bays), bw, 2.7, { open: r() < 0.7 }));
    if (name) out.signs.push(sign(name, Math.min(W - 1, 7), 0.8, [0, 3.45, 0.32], "shop"));
    add(...ledges("front", W, D, W, floors, floorH));
    for (let f = 1; f < floors; f++) {
      const cols = Math.max(1, Math.floor(W / 3.2));
      for (let i = 0; i < cols; i++) {
        const x = -W / 2 + (i + 0.5) * (W / cols);
        if (r() < 0.3 && f < floors) add(...balcony(x, f * floorH + 0.05, 2.4));
        add(...windowParts(x, f * floorH + 1.6, 1.3, 1.5, { grille: r() < 0.5, lit: r() < 0.15 }));
        if (r() < 0.35) add(...acUnit(x + 1.2, f * floorH + 2.4));
      }
    }
    add(...windowGrid("left", W, D, { floors, floorH, faceWidth: D, startFloor: 1, r }));
    add(...windowGrid("right", W, D, { floors, floorH, faceWidth: D, startFloor: 1, r }));
    add(...roof(W, D, H, r, { tanks: 1 + Math.floor(r() * 2), acs: 1, cabin: r() < 0.5, look: LOOK.plaster(tint) }));
  },

  apartment({ W, D, H, r, add, tint = 0 }) {
    const floorH = 3.2;
    const floors = Math.max(2, Math.round((H - 0.6) / floorH));
    add(...plinth(W, D, LOOK.darkConcrete, 0.6));
    add(...entrance(1.6, 2.4, { frame: LOOK.darkFrame, canopy: LOOK.concrete, canopyDepth: 1 }));
    for (let f = 0; f < floors; f++) {
      const cols = Math.max(2, Math.floor(W / 3));
      for (let i = 0; i < cols; i++) {
        const x = -W / 2 + (i + 0.5) * (W / cols);
        if (f === 0 && Math.abs(x) < 1.6) continue;
        if (f > 0 && i % 2 === 0) add(...balcony(x, f * floorH + 0.05, 2.2));
        add(...windowParts(x, f * floorH + 1.6, 1.2, 1.4, { grille: f === 0, lit: r() < 0.15 }));
      }
    }
    add(...ledges("front", W, D, W, floors, floorH));
    add(...windowGrid("left", W, D, { floors, floorH, faceWidth: D, startFloor: 0, r }));
    add(...windowGrid("right", W, D, { floors, floorH, faceWidth: D, startFloor: 0, r }));
    add(...roof(W, D, H, r, { tanks: 2, acs: 2, solar: 1, look: LOOK.plaster(tint) }));
  },

  "office-low"({ W, D, H, r, add }) {
    const floorH = 3.5;
    const floors = Math.max(3, Math.round((H - 0.6) / floorH));
    add(...plinth(W, D, LOOK.darkConcrete, 0.4));
    add(...entrance(2, 2.7, { frame: LOOK.darkFrame }));
    for (let f = 0; f < floors; f++) {
      const y = f * floorH + 1.8;
      for (const s of f === 0 ? [-1, 1] : [0]) {
        const w = f === 0 ? W / 2 - 2.2 : W - 1.2;
        const cx = f === 0 ? s * (W / 4 + 0.6) : 0;
        add(box([w, 1.6, 0.04], [cx, y, 0.02], r() < 0.2 ? LOOK.glassLit : LOOK.glass, { castShadow: false }));
        add(box([w + 0.1, 0.1, 0.14], [cx, y - 0.85, 0.06], LOOK.darkFrame), box([w + 0.1, 0.1, 0.14], [cx, y + 0.85, 0.06], LOOK.darkFrame));
      }
    }
    add(...windowGrid("left", W, D, { floors, floorH, faceWidth: D, startFloor: 0, winW: 2, opts: { frame: LOOK.darkFrame }, r }));
    add(...windowGrid("right", W, D, { floors, floorH, faceWidth: D, startFloor: 0, winW: 2, opts: { frame: LOOK.darkFrame }, r }));
    add(...roof(W, D, H, r, { tanks: 1, acs: 3, look: LOOK.darkTrim }));
  },
};

/** Style per location id (cityLayout LOCATIONS). */
export const LOCATION_STYLE = Object.freeze({
  home: "house",
  street: "cafe",
  mail: "civic",
  bank: "bank",
  office: "tower",
  hospital: "hospital",
  plant: "industrial",
});
