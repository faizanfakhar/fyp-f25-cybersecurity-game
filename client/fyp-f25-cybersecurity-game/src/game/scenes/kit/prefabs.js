import * as THREE from "three";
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

/**
 * Free-standing SecureBank ATM. The skimmer overlay (CityScene) is
 * built around three fixed spots: card slot (0, 1.2, 0.4), keypad
 * shelf (0, 1.05, 0.42) and the camera strip under the hood (y 1.75).
 */
export const ATM = [
  box([1.0, 0.12, 0.72], [0, 0.06, 0], 0x23272b, { rough: 0.7 }), // plinth
  box([1.0, 1.9, 0.7], [0, 1.07, 0], 0x0b3b2e, { rough: 0.45, metal: 0.3 }), // cabinet in bank green
  box([0.86, 1.2, 0.02], [0, 1.2, 0.355], 0xb9bec4, { rough: 0.3, metal: 0.8 }), // brushed steel fascia
  box([0.9, 0.06, 0.24], [0, 1.78, 0.44], 0x1c2023, { rough: 0.5, metal: 0.5 }), // privacy hood
  box([0.06, 0.4, 0.2], [-0.42, 1.57, 0.44], 0x1c2023, { rough: 0.5, metal: 0.5 }),
  box([0.06, 0.4, 0.2], [0.42, 1.57, 0.44], 0x1c2023, { rough: 0.5, metal: 0.5 }),
  box([0.62, 0.4, 0.02], [0, 1.5, 0.37], C.screen, { emissive: 0x2a6fb0, glow: 0.8 }),
  box([0.6, 0.12, 0.25], [0, 1.05, 0.42], 0x2a2e33, { rough: 0.4, metal: 0.6 }), // keypad shelf
  box([0.07, 0.02, 0.05], [-0.18, 1.115, 0.36], 0xc9ccd0, { rough: 0.4, metal: 0.6 }),
  box([0.07, 0.02, 0.05], [-0.09, 1.115, 0.36], 0xc9ccd0, { rough: 0.4, metal: 0.6 }),
  box([0.07, 0.02, 0.05], [0.00, 1.115, 0.36], 0xc9ccd0, { rough: 0.4, metal: 0.6 }),
  box([0.07, 0.02, 0.05], [0.09, 1.115, 0.36], 0xc9ccd0, { rough: 0.4, metal: 0.6 }),
  box([0.07, 0.02, 0.05], [-0.18, 1.115, 0.42], 0xc9ccd0, { rough: 0.4, metal: 0.6 }),
  box([0.07, 0.02, 0.05], [-0.09, 1.115, 0.42], 0xc9ccd0, { rough: 0.4, metal: 0.6 }),
  box([0.07, 0.02, 0.05], [0.00, 1.115, 0.42], 0xc9ccd0, { rough: 0.4, metal: 0.6 }),
  box([0.07, 0.02, 0.05], [0.09, 1.115, 0.42], 0xc9ccd0, { rough: 0.4, metal: 0.6 }),
  box([0.07, 0.02, 0.05], [-0.18, 1.115, 0.48], 0xc9ccd0, { rough: 0.4, metal: 0.6 }),
  box([0.07, 0.02, 0.05], [-0.09, 1.115, 0.48], 0xc9ccd0, { rough: 0.4, metal: 0.6 }),
  box([0.07, 0.02, 0.05], [0.00, 1.115, 0.48], 0xc9ccd0, { rough: 0.4, metal: 0.6 }),
  box([0.07, 0.02, 0.05], [0.09, 1.115, 0.48], 0xc9ccd0, { rough: 0.4, metal: 0.6 }),
  box([0.3, 0.05, 0.12], [0, 1.2, 0.4], C.black), // card slot (skimmer scenario)
  box([0.06, 0.02, 0.01], [0.17, 1.2, 0.465], 0x22c55e, { emissive: 0x22c55e, glow: 1.5 }), // slot light
  box([0.24, 0.03, 0.04], [0.25, 1.3, 0.37], 0x15181c), // receipt slot
  box([0.46, 0.05, 0.06], [0, 0.82, 0.37], 0x15181c), // cash dispenser
  box([0.8, 0.14, 0.02], [0, 1.94, 0.36], 0x0b3b2e, { emissive: 0x1f6f55, glow: 0.6 }), // lit header
];

export const PARKING_METER = [
  cyl([0.12, 0.14, 0.05], [0, 0.025, 0], 0x2b2e31),
  cyl([0.05, 0.05, 1.1], [0, 0.55, 0], 0x4b5157, { rough: 0.4, metal: 0.7 }),
  box([0.28, 0.42, 0.22], [0, 1.3, 0], 0x22343c, { rough: 0.45, metal: 0.5 }),
  box([0.3, 0.05, 0.24], [0, 1.53, 0], 0x1a2328, { rough: 0.5, metal: 0.5 }),
  box([0.2, 0.12, 0.02], [0, 1.38, 0.12], C.screen, { emissive: 0x3aa0b8, glow: 0.7 }),
  box([0.08, 0.02, 0.02], [0, 1.22, 0.115], 0x111111), // coin / card slot
  box([0.2, 0.06, 0.01], [0, 1.13, 0.112], 0xf2b705, { rough: 0.6 }), // "Pay here" band
];

export const CAFE_TABLE = [
  cyl([0.4, 0.4, 0.05], [0, 0.75, 0], C.white),
  cyl([0.04, 0.04, 0.75], [0, 0.37, 0], C.darkMetal),
  box([0.42, 0.05, 0.42], [0.6, 0.45, 0], C.darkWood),
  box([0.42, 0.05, 0.42], [-0.6, 0.45, 0], C.darkWood),
];

/** Café parasol: weighted base, pole, square canvas canopy with a valance (tinted per instance). */
export const UMBRELLA = [
  box([0.5, 0.06, 0.5], [0, 0.03, 0], 0x2b2e31, { rough: 0.6 }),
  cyl([0.025, 0.025, 2.4], [0, 1.2, 0], 0xd8d4cc, { rough: 0.4, metal: 0.6 }),
  { shape: "cone", size: [1.45, 0.45], at: [0, 2.42, 0], color: 0xe9e1cf, tint: true, segments: 4, rotY: Math.PI / 4, rough: 0.95 },
  box([2.05, 0.14, 0.02], [0, 2.13, 1.02], 0xe9e1cf, { tint: true, rough: 0.95 }),
  box([2.05, 0.14, 0.02], [0, 2.13, -1.02], 0xe9e1cf, { tint: true, rough: 0.95 }),
  box([0.02, 0.14, 2.05], [1.02, 2.13, 0], 0xe9e1cf, { tint: true, rough: 0.95 }),
  box([0.02, 0.14, 2.05], [-1.02, 2.13, 0], 0xe9e1cf, { tint: true, rough: 0.95 }),
  cyl([0.04, 0.04, 0.12], [0, 2.7, 0], 0xd8d4cc),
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

/** Woven rug: darker border, field, and a thin inner band. */
export const RUG = (color, w, d) => {
  const dark = new THREE.Color(color).multiplyScalar(0.55).getHex();
  const light = new THREE.Color(color).lerp(new THREE.Color(0xf1e3c8), 0.55).getHex();
  return [
    box([w, 0.015, d], [0, 0.008, 0], dark, { rough: 1 }),
    box([w - 0.3, 0.017, d - 0.3], [0, 0.009, 0], light, { rough: 1 }),
    box([w - 0.4, 0.019, d - 0.4], [0, 0.01, 0], color, { rough: 1 }),
  ];
};

/** Service counter: recessed kick plinth, panelled front, stone top. */
export const COUNTER = (w, color = C.wood) => {
  const groove = new THREE.Color(color).multiplyScalar(0.7).getHex();
  const panels = Math.max(1, Math.round(w / 1.2));
  const parts = [
    box([w - 0.1, 0.1, 0.6], [0, 0.05, -0.03], 0x1f2328, { rough: 0.8 }),
    box([w, 0.95, 0.7], [0, 0.575, 0], color, { rough: 0.55 }),
    box([w + 0.1, 0.05, 0.8], [0, 1.075, 0], 0xe9e5dd, { rough: 0.3 }),
  ];
  for (let i = 1; i < panels; i++) parts.push(box([0.03, 0.85, 0.01], [-w / 2 + (i * w) / panels, 0.58, 0.355], groove));
  parts.push(box([w - 0.1, 0.03, 0.01], [0, 0.98, 0.355], groove));
  return parts;
};

export const WALL_SCREEN = (w, h, glow = 0x1d4ed8) => [
  box([w, h, 0.05], [0, 0, 0], 0x14161a, { rough: 0.4, metal: 0.3 }),
  box([w - 0.06, h - 0.06, 0.01], [0, 0, 0.03], C.screen, { emissive: glow, glow: 0.6, rough: 0.15 }),
];

export const KIOSK = [
  box([0.5, 0.08, 0.42], [0, 0.04, 0], 0x1f2328),
  box([0.56, 1.0, 0.46], [0, 0.58, 0], 0x3b4148, { rough: 0.4, metal: 0.5 }),
  box([0.6, 0.46, 0.08], [0, 1.25, 0.05], 0x23272d, { rotX: -0.35, rough: 0.4, metal: 0.4 }),
  box([0.5, 0.36, 0.02], [0, 1.26, 0.1], C.screen, { emissive: 0x2a7fa8, glow: 0.7, rotX: -0.35 }),
  box([0.3, 0.02, 0.12], [0, 0.95, 0.25], 0x15181c), // card / receipt slot
];

export const PARCEL_STACK = [
  box([0.5, 0.35, 0.4], [0, 0.18, 0], 0xb98c5a, { rough: 0.95 }),
  box([0.08, 0.352, 0.402], [0, 0.18, 0], 0xd9c7a1, { rough: 0.6 }),
  box([0.4, 0.3, 0.35], [0.1, 0.5, 0], 0xa97c4b, { rough: 0.95 }),
  box([0.402, 0.06, 0.352], [0.1, 0.62, 0], 0xd9c7a1, { rough: 0.6 }),
  box([0.35, 0.25, 0.3], [-0.05, 0.78, 0.02], 0xbf9462, { rough: 0.95 }),
  box([0.2, 0.01, 0.12], [-0.05, 0.906, 0.05], 0xf4f4f0), // shipping label
];

export const SERVER_RACK = [
  box([0.7, 2.0, 0.9], [0, 1.0, 0], 0x15171b, { rough: 0.5, metal: 0.5 }),
  ...Array.from({ length: 8 }, (_, i) => box([0.6, 0.15, 0.01], [0, 0.3 + i * 0.2, 0.455], 0x262a31, { rough: 0.4, metal: 0.6 })),
  ...Array.from({ length: 8 }, (_, i) => box([0.03, 0.02, 0.01], [0.24, 0.3 + i * 0.2, 0.462], 0x22c55e, { emissive: i % 3 ? 0x22c55e : 0xf59e0b, glow: 1.5 })),
];

export const SECURE_DOOR = [
  box([1.3, 2.3, 0.12], [0, 1.15, 0], C.metal),
  box([0.18, 0.28, 0.06], [0.85, 1.25, 0.08], C.black),
  box([0.1, 0.06, 0.01], [0.85, 1.32, 0.115], 0xef4444, { emissive: 0xef4444 }),
];

export const HOSPITAL_BED = [
  ...[[-0.4, -0.9], [0.4, -0.9], [-0.4, 0.9], [0.4, 0.9]].map(([x, z]) => box([0.05, 0.45, 0.05], [x, 0.25, z], 0x9aa1a9, { metal: 0.7, rough: 0.35 })),
  box([0.95, 0.12, 2.0], [0, 0.52, 0], 0xd7dbe0, { metal: 0.4, rough: 0.4 }),
  box([0.9, 0.16, 1.9], [0, 0.66, 0], 0xf4f6f8),
  box([0.92, 0.04, 1.2], [0, 0.75, 0.35], 0x8fb3d9), // blanket
  box([0.6, 0.1, 0.35], [0, 0.78, -0.72], 0xffffff), // pillow
  box([0.95, 0.6, 0.06], [0, 0.95, -0.98], 0xc8ccd2, { metal: 0.5, rough: 0.35 }),
  box([0.04, 0.2, 1.0], [-0.47, 0.85, -0.1], 0x9aa1a9, { metal: 0.7, rough: 0.35 }), // side rails
  box([0.04, 0.2, 1.0], [0.47, 0.85, -0.1], 0x9aa1a9, { metal: 0.7, rough: 0.35 }),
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
