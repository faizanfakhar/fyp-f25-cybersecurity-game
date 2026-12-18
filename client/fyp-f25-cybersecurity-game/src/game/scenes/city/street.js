// ============================================================
// street.js — the ground plane of the city: asphalt road with
// painted markings and zebra crossings, kerbs, paved footpaths and
// forecourts, the back lane, plus the prefabs of the street
// furniture (lamps, traffic signals, bollards, trees, signposts).
// All in world space; CityScene merges / instances them.
// ============================================================

import { TEXTURE } from "../../render/textures";
import { STREET, LAMP_XS } from "../cityLayout";
import { ROAD_HALF, CROSSINGS, CROSSING_WIDTH, FRONT_Z, BACK_LANE, BOUNDS } from "./cityPlan";

const HALF_ROAD = STREET.roadWidth / 2; // 5
const KERB_W = 0.3;
const PAVE_Y = 0.03;

export const STREET_LOOK = {
  asphalt: { surface: TEXTURE.asphalt, color: 0x9a9a9a, rough: 0.92, uvScale: 1 },
  laneAsphalt: { surface: TEXTURE.asphalt, color: 0x86847f, rough: 0.95, uvScale: 1 },
  paving: { surface: TEXTURE.paving, color: 0xd9d3c9, rough: 0.85 },
  forecourt: { surface: TEXTURE.paving, color: 0xc9c1b4, rough: 0.85, uvScale: 1.4 },
  kerb: { surface: TEXTURE.concrete, color: 0xdedad2, uvScale: 2 },
  ground: { surface: TEXTURE.concrete, color: 0xa99f90, uvScale: 0.25, rough: 0.95 },
  grass: { surface: TEXTURE.grass, color: 0xb9c79a, uvScale: 0.7, rough: 0.95 },
  soil: { color: 0x4a3b2c, rough: 1 },
  paint: { color: 0xeeeeea, rough: 0.6 },
  yellowPaint: { color: 0xe8b923, rough: 0.6 },
  iron: { color: 0x2b2e31, rough: 0.55, metal: 0.7 },
  pole: { color: 0x5d646b, rough: 0.45, metal: 0.8 },
  lampHead: { color: 0x3a3f44, rough: 0.4, metal: 0.7 },
  lampLens: { color: 0xfff6e0, emissive: 0xfff1d0, glow: 1.2 },
  bark: { color: 0x5a4632, rough: 0.95 },
  leaves: [{ color: 0x46693a, rough: 0.95 }, { color: 0x3a5c30, rough: 0.95 }, { color: 0x587a3f, rough: 0.95 }],
};

const box = (size, at, look, extra = {}) => ({ shape: "box", size, at, ...look, ...extra });
const cyl = (size, at, look, extra = {}) => ({ shape: "cyl", size, at, ...look, ...extra });

/** Road, kerbs, footpaths, forecourts, back lanes and the ground. World-space parts. */
export function groundParts() {
  const L = ROAD_HALF * 2;
  const paveW = STREET.pavementWidth - KERB_W; // kerb is part of the footpath
  const parts = [
    box([L, 0.02, STREET.roadWidth], [0, 0.0, 0], STREET_LOOK.asphalt, { castShadow: false }),
    // Ground under everything else (between and behind buildings).
    box([L + 60, 0.02, BOUNDS.z * 2 + 120], [0, -0.012, 0], STREET_LOOK.ground, { castShadow: false }),
  ];
  for (const s of [-1, 1]) {
    parts.push(
      box([L, 0.15, KERB_W], [0, 0.075, s * (HALF_ROAD + KERB_W / 2)], STREET_LOOK.kerb),
      box([L, 0.02, paveW], [0, PAVE_Y, s * (HALF_ROAD + KERB_W + paveW / 2)], STREET_LOOK.paving, { castShadow: false }),
      box([L, 0.02, FRONT_Z - 10], [0, PAVE_Y - 0.005, s * (10 + (FRONT_Z - 10) / 2)], STREET_LOOK.forecourt, { castShadow: false }),
      // Back lane with its own kerbs.
      box([L, 0.02, BACK_LANE.far - BACK_LANE.near], [0, 0.004, s * (BACK_LANE.near + BACK_LANE.far) / 2], STREET_LOOK.laneAsphalt, { castShadow: false }),
      box([L, 0.12, 0.25], [0, 0.06, s * BACK_LANE.near], STREET_LOOK.kerb),
      box([L, 0.12, 0.25], [0, 0.06, s * BACK_LANE.far], STREET_LOOK.kerb),
    );
  }
  return parts;
}

/** Painted lines: dashed centre, solid edges, zebra crossings and stop lines. */
export function markingParts() {
  const parts = [];
  const y = 0.014;
  const nearCrossing = (x, pad) => CROSSINGS.some((c) => Math.abs(c - x) < CROSSING_WIDTH / 2 + pad);
  for (let x = -ROAD_HALF; x < ROAD_HALF; x += 6) {
    if (!nearCrossing(x + 1.5, 5)) parts.push(box([3, 0.006, 0.14], [x + 1.5, y, 0], STREET_LOOK.paint, { castShadow: false }));
  }
  for (const s of [-1, 1]) {
    // Solid edge line, broken at the crossings.
    let start = -ROAD_HALF;
    for (const c of [...CROSSINGS, ROAD_HALF + 10]) {
      const end = Math.min(c - CROSSING_WIDTH / 2 - 0.5, ROAD_HALF);
      if (end > start) parts.push(box([end - start, 0.006, 0.12], [(start + end) / 2, y, s * (HALF_ROAD - 0.35)], STREET_LOOK.paint, { castShadow: false }));
      start = c + CROSSING_WIDTH / 2 + 0.5;
    }
  }
  for (const c of CROSSINGS) {
    for (let z = -HALF_ROAD + 0.5; z <= HALF_ROAD - 0.4; z += 1.0) {
      parts.push(box([CROSSING_WIDTH, 0.006, 0.5], [c, y, z + 0.25], STREET_LOOK.paint, { castShadow: false }));
    }
    // Stop lines (traffic keeps left: north half drives +x, south half -x).
    parts.push(box([0.35, 0.006, HALF_ROAD - 0.3], [c - CROSSING_WIDTH / 2 - 1.6, y, -(HALF_ROAD - 0.3) / 2 - 0.15], STREET_LOOK.paint, { castShadow: false }));
    parts.push(box([0.35, 0.006, HALF_ROAD - 0.3], [c + CROSSING_WIDTH / 2 + 1.6, y, (HALF_ROAD - 0.3) / 2 + 0.15], STREET_LOOK.paint, { castShadow: false }));
    // Dropped kerb markers (yellow tactile strip) on both footpaths.
    for (const s of [-1, 1]) parts.push(box([CROSSING_WIDTH - 0.4, 0.01, 0.6], [c, PAVE_Y + 0.008, s * (HALF_ROAD + 0.75)], STREET_LOOK.yellowPaint, { castShadow: false }));
  }
  return parts;
}

/** Manholes on the road and drain grates along the kerbs. */
export function drainParts() {
  const parts = [];
  for (let x = -ROAD_HALF + 12; x < ROAD_HALF; x += 27) {
    parts.push(cyl([0.36, 0.36, 0.012], [x + 5, 0.016, (x % 2 ? 1 : -1) * 1.6], STREET_LOOK.iron, { segments: 16, castShadow: false }));
    for (const s of [-1, 1]) parts.push(box([0.9, 0.012, 0.35], [x, 0.016, s * (HALF_ROAD - 0.25)], STREET_LOOK.iron, { castShadow: false }));
  }
  return parts;
}

// ── Prefabs (origin on the ground, front facing +Z) ────────────

/** Modern street lamp: tapered pole, arm over the road, LED head. */
export const LAMP = [
  cyl([0.06, 0.11, 6.6], [0, 3.3, 0], STREET_LOOK.pole),
  cyl([0.16, 0.2, 0.4], [0, 0.2, 0], STREET_LOOK.pole),
  box([0.08, 0.08, 1.5], [0, 6.55, 0.72], STREET_LOOK.pole),
  box([0.34, 0.1, 0.7], [0, 6.5, 1.45], STREET_LOOK.lampHead),
  box([0.26, 0.02, 0.56], [0, 6.44, 1.45], STREET_LOOK.lampLens, { castShadow: false }),
];

/** Traffic signal on a pole; lenses are separate (they change). */
export const SIGNAL_POLE = [
  cyl([0.07, 0.09, 3.6], [0, 1.8, 0], STREET_LOOK.pole),
  box([0.36, 1.05, 0.26], [0, 3.35, 0.12], STREET_LOOK.iron),
  box([0.5, 1.2, 0.04], [0, 3.35, -0.02], STREET_LOOK.iron),
  // Push-button box for pedestrians.
  box([0.12, 0.2, 0.1], [0, 1.15, 0.1], { color: 0xd9b400, rough: 0.5 }),
];
/** Lens offsets (from the pole origin), red → amber → green, facing +Z. */
export const SIGNAL_LENSES = [
  [0, 3.68, 0.26],
  [0, 3.35, 0.26],
  [0, 3.02, 0.26],
];

export const BOLLARD = [
  cyl([0.08, 0.09, 0.9], [0, 0.45, 0], STREET_LOOK.iron, { segments: 8 }),
  cyl([0.085, 0.085, 0.06], [0, 0.78, 0], STREET_LOOK.yellowPaint, { segments: 8 }),
];

/** A natural-looking broadleaf tree with a tree pit. scale ≈ 1 → about 6 m. */
export const TREE = [
  box([1.2, 0.03, 1.2], [0, 0.04, 0], STREET_LOOK.soil, { castShadow: false }),
  box([1.3, 0.08, 0.08], [0, 0.07, 0.62], STREET_LOOK.kerb),
  box([1.3, 0.08, 0.08], [0, 0.07, -0.62], STREET_LOOK.kerb),
  box([0.08, 0.08, 1.3], [0.62, 0.07, 0], STREET_LOOK.kerb),
  box([0.08, 0.08, 1.3], [-0.62, 0.07, 0], STREET_LOOK.kerb),
  cyl([0.11, 0.17, 3.2], [0, 1.6, 0], STREET_LOOK.bark, { segments: 7 }),
  cyl([0.05, 0.08, 1.6], [0.35, 3.1, 0.1], STREET_LOOK.bark, { segments: 5, rotZ: -0.6 }),
  cyl([0.05, 0.08, 1.4], [-0.3, 3.2, -0.15], STREET_LOOK.bark, { segments: 5, rotZ: 0.55 }),
];

/**
 * The tree's leaves, instanced separately from TREE (same places) so
 * CityScene can hide a canopy that blocks the camera's view of the
 * player (player/occlusion.js). Same draw calls: leaves were their own
 * meshes already.
 */
export const TREE_CANOPY = [
  { shape: "sphere", size: [0.95], at: [0, 4.55, 0], ...STREET_LOOK.leaves[0], detail: 1, scaleY: 0.82 },
  { shape: "sphere", size: [0.8], at: [0.85, 4.15, 0.3], ...STREET_LOOK.leaves[1], detail: 1, scaleY: 0.82 },
  { shape: "sphere", size: [0.78], at: [-0.8, 4.2, -0.25], ...STREET_LOOK.leaves[2], detail: 1, scaleY: 0.82 },
  { shape: "sphere", size: [0.7], at: [0.25, 5.15, -0.45], ...STREET_LOOK.leaves[1], detail: 1, scaleY: 0.82 },
  { shape: "sphere", size: [0.72], at: [-0.35, 4.9, 0.65], ...STREET_LOOK.leaves[0], detail: 1, scaleY: 0.82 },
  { shape: "sphere", size: [0.62], at: [0.75, 4.85, -0.55], ...STREET_LOOK.leaves[2], detail: 1, scaleY: 0.82 },
  { shape: "sphere", size: [0.6], at: [-0.9, 4.75, 0.35], ...STREET_LOOK.leaves[1], detail: 1, scaleY: 0.82 },
  { shape: "sphere", size: [0.55], at: [0.1, 3.75, 0.75], ...STREET_LOOK.leaves[2], detail: 1, scaleY: 0.82 },
  { shape: "sphere", size: [0.58], at: [0.3, 3.8, -0.8], ...STREET_LOOK.leaves[0], detail: 1, scaleY: 0.82 },
  { shape: "sphere", size: [0.5], at: [-0.2, 5.55, 0.1], ...STREET_LOOK.leaves[2], detail: 1, scaleY: 0.82 },
];

/** Signposts: pole + a sign (painted from the atlas). */
export const SIGN_POST = [cyl([0.04, 0.04, 2.6], [0, 1.3, 0], STREET_LOOK.pole, { segments: 8 })];

/** Lamp places: both footpaths, arm over the road. */
export function lampPlaces() {
  const places = [];
  for (const x of LAMP_XS) {
    for (const side of [-1, 1]) places.push({ x, z: side * (HALF_ROAD + 0.6), rotY: side > 0 ? Math.PI : 0 });
  }
  return places;
}

/** Bollards guarding each crossing's footpath ends. */
export function bollardPlaces() {
  const places = [];
  for (const c of CROSSINGS) {
    for (const s of [-1, 1]) {
      for (const dx of [-CROSSING_WIDTH / 2 - 0.4, CROSSING_WIDTH / 2 + 0.4]) places.push({ x: c + dx, z: s * (HALF_ROAD + 0.45) });
    }
  }
  return places;
}

/** Signposts with their sign specs: pedestrian crossing signs and street names. */
export function signposts() {
  const posts = [];
  for (const c of CROSSINGS) {
    // Facing the oncoming traffic of each kerb's lane.
    posts.push({ x: c + CROSSING_WIDTH / 2 + 2.6, z: HALF_ROAD + 0.55, rotY: Math.PI / 2, sign: { text: "🚸 Pedestrian crossing", width: 1.5, height: 0.42, style: "door" } });
    posts.push({ x: c - CROSSING_WIDTH / 2 - 2.6, z: -(HALF_ROAD + 0.55), rotY: -Math.PI / 2, sign: { text: "🚸 Pedestrian crossing", width: 1.5, height: 0.42, style: "door" } });
  }
  posts.push({ x: -96, z: HALF_ROAD + 0.55, rotY: Math.PI, sign: { text: "Iqbal Avenue", width: 1.6, height: 0.36, style: "mail" } });
  posts.push({ x: 40, z: -(HALF_ROAD + 0.55), rotY: 0, sign: { text: "Iqbal Avenue", width: 1.6, height: 0.36, style: "mail" } });
  posts.push({ x: -20, z: -(HALF_ROAD + 0.55), rotY: 0, sign: { text: "Max 40 km/h", width: 1.1, height: 0.4, style: "hospital" } });
  return posts;
}
