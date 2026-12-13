// ============================================================
// prefabs.js — low-poly placeholder props (see props.js for the
// part format). Origin on the floor, front facing +Z. Sizes are
// metres. Each is swapped for a CC0 model once docs/ASSETS.md
// packs are in public/models/ (same placement data).
// ============================================================

const C = {
  wood: 0x9a6b43,
  darkWood: 0x6b4a2f,
  metal: 0x6b7280,
  darkMetal: 0x374151,
  black: 0x111827,
  screen: 0x0f172a,
  white: 0xf3f4f6,
  leaf: 0x4f9d4a,
  leafDark: 0x3d7f3a,
  trunk: 0x7a5232,
  glass: 0x93c5fd,
};
export { C as PALETTE };

const box = (size, at, color, extra = {}) => ({ shape: "box", size, at, color, ...extra });
const cyl = (size, at, color, extra = {}) => ({ shape: "cyl", size, at, color, ...extra });

// ── Street ───────────────────────────────────────────────────
export const TREE = [
  cyl([0.14, 0.2, 1.6], [0, 0.8, 0], C.trunk),
  { shape: "sphere", size: [1.3], at: [0, 2.3, 0], color: C.leaf, detail: 0 },
  { shape: "sphere", size: [0.9], at: [0.4, 3.0, 0.2], color: C.leafDark, detail: 0 },
];

export const BENCH = [
  box([1.8, 0.08, 0.5], [0, 0.45, 0], C.wood),
  box([1.8, 0.4, 0.08], [0, 0.7, -0.22], C.wood),
  box([0.08, 0.45, 0.45], [-0.8, 0.22, 0], C.darkMetal),
  box([0.08, 0.45, 0.45], [0.8, 0.22, 0], C.darkMetal),
];

/** Body is tinted per instance (place.color). */
export const CAR = [
  box([1.8, 0.6, 4.0], [0, 0.55, 0], 0xdc2626, { tint: true }),
  box([1.6, 0.5, 2.0], [0, 1.1, -0.2], C.glass),
  cyl([0.34, 0.34, 1.9], [0, 0.34, 1.3], C.black, { rotZ: Math.PI / 2 }),
  cyl([0.34, 0.34, 1.9], [0, 0.34, -1.3], C.black, { rotZ: Math.PI / 2 }),
];

export const ATM = [
  box([1.0, 2.0, 0.7], [0, 1.0, 0], 0x1e3a5f),
  box([0.7, 0.45, 0.05], [0, 1.45, 0.36], C.screen, { emissive: 0x1d4ed8 }),
  box([0.6, 0.12, 0.25], [0, 1.05, 0.42], C.darkMetal),
  box([0.3, 0.05, 0.12], [0, 1.2, 0.4], C.black), // card slot (skimmer scenario)
];

export const PARKING_METER = [
  cyl([0.05, 0.05, 1.1], [0, 0.55, 0], C.darkMetal),
  box([0.28, 0.42, 0.22], [0, 1.3, 0], 0x0f766e),
  box([0.2, 0.12, 0.02], [0, 1.38, 0.12], C.screen, { emissive: 0x0e7490 }),
];

export const CAFE_TABLE = [
  cyl([0.4, 0.4, 0.05], [0, 0.75, 0], C.white),
  cyl([0.04, 0.04, 0.75], [0, 0.37, 0], C.darkMetal),
  box([0.42, 0.05, 0.42], [0.6, 0.45, 0], C.darkWood),
  box([0.42, 0.05, 0.42], [-0.6, 0.45, 0], C.darkWood),
];

export const UMBRELLA = [
  cyl([0.03, 0.03, 2.3], [0, 1.15, 0], C.darkMetal),
  { shape: "cone", size: [1.3, 0.5], at: [0, 2.4, 0], color: 0xf97316, tint: true, segments: 8 },
];

export const BIN = [cyl([0.28, 0.24, 0.9], [0, 0.45, 0], 0x15803d)];

export const SHOP_SIGN = (color) => [box([3.6, 0.7, 0.15], [0, 0, 0], color)];

// ── Indoors: general ─────────────────────────────────────────
export const DESK = [
  box([1.6, 0.06, 0.8], [0, 0.75, 0], C.wood),
  box([0.06, 0.72, 0.75], [-0.75, 0.36, 0], C.darkWood),
  box([0.06, 0.72, 0.75], [0.75, 0.36, 0], C.darkWood),
];

export const CHAIR = [
  box([0.5, 0.08, 0.5], [0, 0.48, 0], C.black),
  box([0.5, 0.55, 0.08], [0, 0.78, -0.22], C.black),
  cyl([0.04, 0.04, 0.45], [0, 0.23, 0], C.metal),
];

export const MONITOR = [
  box([0.62, 0.38, 0.04], [0, 1.1, -0.15], C.black),
  box([0.56, 0.32, 0.01], [0, 1.1, -0.125], C.screen, { emissive: 0x1e40af }),
  box([0.06, 0.25, 0.06], [0, 0.9, -0.17], C.darkMetal),
];

export const LAPTOP = [
  box([0.38, 0.02, 0.26], [0, 0.79, 0.05], C.darkMetal),
  box([0.38, 0.25, 0.02], [0, 0.91, -0.08], C.darkMetal, { rotX: -0.2 }),
  box([0.34, 0.21, 0.005], [0, 0.91, -0.068], C.screen, { emissive: 0x2563eb, rotX: -0.2 }),
];

export const ROUTER = [
  box([0.32, 0.06, 0.2], [0, 0.03, 0], C.white),
  box([0.02, 0.22, 0.02], [-0.12, 0.14, -0.08], C.darkMetal),
  box([0.02, 0.22, 0.02], [0.12, 0.14, -0.08], C.darkMetal),
  box([0.2, 0.01, 0.005], [0, 0.04, 0.1], 0x22c55e, { emissive: 0x22c55e }),
];

export const SOFA = [
  box([2.0, 0.45, 0.9], [0, 0.25, 0], 0x475569),
  box([2.0, 0.5, 0.2], [0, 0.65, -0.35], 0x475569),
  box([0.2, 0.3, 0.9], [-0.9, 0.55, 0], 0x334155),
  box([0.2, 0.3, 0.9], [0.9, 0.55, 0], 0x334155),
];

export const BED = [
  box([1.6, 0.4, 2.1], [0, 0.2, 0], C.darkWood),
  box([1.5, 0.15, 2.0], [0, 0.47, 0], C.white),
  box([1.6, 0.8, 0.1], [0, 0.6, -1.0], C.darkWood),
];

export const SHELF = [
  box([1.2, 1.8, 0.35], [0, 0.9, 0], C.darkWood),
  box([1.1, 0.04, 0.3], [0, 0.6, 0.02], C.wood),
  box([1.1, 0.04, 0.3], [0, 1.2, 0.02], C.wood),
];

export const PLANT = [
  cyl([0.22, 0.18, 0.4], [0, 0.2, 0], 0xb45309),
  { shape: "sphere", size: [0.38], at: [0, 0.65, 0], color: C.leaf, detail: 0 },
];

export const RUG = (color, w, d) => [box([w, 0.02, d], [0, 0.01, 0], color)];

export const COUNTER = (w, color = C.wood) => [
  box([w, 1.05, 0.7], [0, 0.52, 0], color),
  box([w + 0.1, 0.05, 0.8], [0, 1.07, 0], C.white),
];

export const WALL_SCREEN = (w, h, glow = 0x1d4ed8) => [
  box([w, h, 0.06], [0, 0, 0], C.black),
  box([w - 0.1, h - 0.1, 0.01], [0, 0, 0.035], C.screen, { emissive: glow }),
];

export const KIOSK = [
  box([0.6, 1.1, 0.5], [0, 0.55, 0], C.darkMetal),
  box([0.5, 0.36, 0.04], [0, 1.25, 0.05], C.screen, { emissive: 0x0891b2, rotX: -0.35 }),
];

export const PARCEL_STACK = [
  box([0.5, 0.35, 0.4], [0, 0.18, 0], 0xc08a4f),
  box([0.4, 0.3, 0.35], [0.1, 0.5, 0], 0xb07a40),
  box([0.35, 0.25, 0.3], [-0.05, 0.78, 0.02], 0xc08a4f),
];

export const SERVER_RACK = [
  box([0.7, 2.0, 0.9], [0, 1.0, 0], C.black),
  box([0.6, 1.7, 0.01], [0, 1.05, 0.455], 0x1f2937, { emissive: 0x064e3b }),
];

export const SECURE_DOOR = [
  box([1.3, 2.3, 0.12], [0, 1.15, 0], C.metal),
  box([0.18, 0.28, 0.06], [0.85, 1.25, 0.08], C.black),
  box([0.1, 0.06, 0.01], [0.85, 1.32, 0.115], 0xef4444, { emissive: 0xef4444 }),
];

export const HOSPITAL_BED = [
  box([0.95, 0.5, 2.0], [0, 0.45, 0], C.white),
  box([0.9, 0.12, 1.9], [0, 0.76, 0], 0xbfdbfe),
  box([0.95, 0.6, 0.06], [0, 0.95, -0.98], C.metal),
];

export const INFUSION_PUMP = [
  cyl([0.03, 0.03, 1.7], [0, 0.85, 0], C.metal),
  box([0.26, 0.32, 0.18], [0, 1.15, 0.05], C.white),
  box([0.18, 0.1, 0.01], [0, 1.2, 0.145], C.screen, { emissive: 0x16a34a }),
];

export const BADGE_READER = [
  cyl([0.05, 0.05, 1.1], [0, 0.55, 0], C.darkMetal),
  box([0.22, 0.3, 0.1], [0, 1.2, 0], C.black),
  box([0.12, 0.08, 0.01], [0, 1.26, 0.055], 0x22c55e, { emissive: 0x22c55e }),
];

export const HMI_CONSOLE = [
  box([2.4, 0.9, 0.8], [0, 0.45, 0], C.darkMetal, { rotX: 0 }),
  box([2.2, 0.6, 0.05], [0, 1.25, -0.25], C.black, { rotX: -0.25 }),
  box([2.1, 0.5, 0.01], [0, 1.25, -0.22], C.screen, { emissive: 0x0e7490, rotX: -0.25 }),
];

export const TURBINE = [
  cyl([1.4, 1.4, 5.5], [0, 1.6, 0], 0x64748b, { rotZ: Math.PI / 2, segments: 14 }),
  box([3.0, 1.2, 2.6], [0, 0.6, 0], C.darkMetal),
  cyl([0.6, 1.0, 1.4], [3.2, 1.6, 0], 0x475569, { rotZ: Math.PI / 2, segments: 12 }),
];

export const PIPE_RUN = (len) => [
  cyl([0.22, 0.22, len], [0, 2.6, 0], 0xb45309, { rotZ: Math.PI / 2, segments: 10 }),
  cyl([0.22, 0.22, len], [0, 3.2, 0], 0x0f766e, { rotZ: Math.PI / 2, segments: 10 }),
];

export const GAUGE = [
  cyl([0.05, 0.05, 1.3], [0, 0.65, 0], C.darkMetal),
  cyl([0.22, 0.22, 0.08], [0, 1.4, 0], C.white, { rotX: Math.PI / 2, segments: 14 }),
  box([0.02, 0.16, 0.01], [0.04, 1.42, 0.045], 0xdc2626, { rotZ: -0.6 }),
];

// ── People (placeholder until the rigged CC0 characters) ─────
/** Standing person; body tinted per instance. Origin at the feet. */
export const PERSON = [
  { shape: "cyl", size: [0.26, 0.3, 1.1], at: [0, 0.75, 0], color: 0x2563eb, tint: true },
  { shape: "sphere", size: [0.2], at: [0, 1.5, 0], color: 0xe0b894, detail: 1 },
];
