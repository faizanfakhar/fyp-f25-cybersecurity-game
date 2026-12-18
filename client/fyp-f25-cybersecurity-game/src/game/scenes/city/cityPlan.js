// ============================================================
// cityPlan.js — where everything around the seven locations goes:
// filler shop-houses that close the gaps in the street frontage,
// zebra crossings with traffic signals, parked cars, the back lane
// and background blocks, and a distant skyline. Deterministic
// (seeded) and pure, so tests can check that nothing covers a
// door, an interactable or another building.
//
// World axes as in cityLayout.js: the street runs along X, the
// road is |z| < 5, pavements 5–10, building fronts at |z| = 12.
// ============================================================

import { LOCATIONS, PAVEMENT_EDGE, BUILDING_SETBACK, STREET, footprint, footprintsOverlap } from "../cityLayout";

export const FRONT_Z = PAVEMENT_EDGE + BUILDING_SETBACK; // 12
/** The road is drawn this far either side of 0 (beyond the walkable ±120). */
export const ROAD_HALF = 170;
/** The player cannot walk past these (invisible walls). */
export const BOUNDS = Object.freeze({ x: STREET.length / 2 + 20, z: 46 });
/** Back lane behind the frontage, then background blocks. */
export const BACK_LANE = Object.freeze({ near: 38, far: 44 });
export const BACK_BLOCK_Z = 48;

/** Zebra crossings (x of their centre line) with traffic signals. */
export const CROSSINGS = Object.freeze([-62, 12, 66]);
export const CROSSING_WIDTH = 4;

/** Parked cars: x, side (+1 south kerb, -1 north kerb). */
export const PARKED_CARS = Object.freeze([
  { x: -88, side: 1 }, { x: -52, side: -1 }, { x: -28, side: 1 }, { x: 2, side: -1 },
  { x: 30, side: 1 }, { x: 52, side: -1 }, { x: 90, side: 1 }, { x: -104, side: -1 },
]);
export const CAR_KERB_Z = 3.7;
export const CAR_LENGTH = 4.6;

/** Small seeded RNG (mulberry32). */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fictional shop names for the filler signboards (no real brands). */
export const SHOP_NAMES = Object.freeze([
  "Al-Noor Pharmacy", "City Tailors", "Fresh Bakers", "Rehman Electronics", "Sadaf Mobile Repair",
  "Green Valley Grocers", "Shan Book Depot", "Nadia Beauty Salon", "Bilal Hardware", "Fast Print & Copy",
  "Zaika Kebab House", "Mehran Opticians", "Gul Florists", "Raza Travel Agency", "Hamza Sweets",
]);

const FILLER_STYLES = ["shophouse", "shophouse", "apartment", "shophouse", "office-low"];

/**
 * Filler buildings in the gaps between the locations, per side. They
 * keep a 2 m alley from each location and from each other.
 * @returns {{ id, x, side, width, depth, height, floors, style, sign, tint }[]}
 */
export function frontageLots(seed = 7) {
  const r = rng(seed);
  const lots = [];
  let signIndex = 0;
  for (const side of [-1, 1]) {
    const taken = LOCATIONS.filter((l) => l.side === side)
      .map((l) => [l.x - l.width / 2, l.x + l.width / 2])
      .sort((a, b) => a[0] - b[0]);
    const edges = [[-ROAD_HALF + 10, -ROAD_HALF + 10], ...taken, [ROAD_HALF - 10, ROAD_HALF - 10]];
    for (let i = 0; i < edges.length - 1; i++) {
      let x = edges[i][1] + 2;
      const end = edges[i + 1][0] - 2;
      while (end - x >= 7) {
        const width = Math.min(end - x, 7 + Math.floor(r() * 7));
        if (end - (x + width) < 7 && end - (x + width) > 0) {
          // Use up a short remainder rather than leaving a sliver.
          const rest = end - x;
          if (rest <= 16) {
            lots.push(makeLot(r, x, rest, side, lots.length, signIndex++));
            break;
          }
        }
        lots.push(makeLot(r, x, width, side, lots.length, signIndex++));
        x += width + (r() < 0.35 ? 2 : 0.2); // sometimes an alley
      }
    }
  }
  return lots;
}

function makeLot(r, x0, width, side, n, signIndex) {
  const style = FILLER_STYLES[Math.floor(r() * FILLER_STYLES.length)];
  const floors = style === "office-low" ? 4 + Math.floor(r() * 3) : 2 + Math.floor(r() * 3);
  const floorH = style === "office-low" ? 3.5 : 3.2;
  return {
    id: `filler-${n}`,
    x: x0 + width / 2,
    side,
    width,
    depth: 10 + Math.floor(r() * 4),
    floors,
    height: floors * floorH + 0.6,
    floorH,
    style,
    sign: style === "shophouse" ? SHOP_NAMES[signIndex % SHOP_NAMES.length] : null,
    tint: Math.floor(r() * 5),
  };
}

/** Footprint of a filler lot (same shape as cityLayout's footprint()). */
export function lotFootprint(lot) {
  const near = lot.side * FRONT_Z;
  const far = lot.side * (FRONT_Z + lot.depth);
  return { minX: lot.x - lot.width / 2, maxX: lot.x + lot.width / 2, minZ: Math.min(near, far), maxZ: Math.max(near, far) };
}

/**
 * Background blocks behind the back lane (no colliders: the player
 * cannot get there). Rows of simple masses at varying heights.
 */
export function backBlocks(seed = 11) {
  const r = rng(seed);
  const blocks = [];
  for (const side of [-1, 1]) {
    for (let row = 0; row < 2; row++) {
      const z0 = BACK_BLOCK_Z + row * 24;
      let x = -ROAD_HALF;
      while (x < ROAD_HALF) {
        const width = 10 + Math.floor(r() * 12);
        const height = 7 + Math.floor(r() * (row ? 26 : 16));
        const depth = 12 + Math.floor(r() * 8);
        blocks.push({ x: x + width / 2, z: side * (z0 + depth / 2), width, depth, height, tint: Math.floor(r() * 5) });
        x += width + 1 + Math.floor(r() * 3);
      }
    }
  }
  return blocks;
}

/** A ring of tall far-away towers for the horizon. */
export function skyline(seed = 23, count = 44) {
  const r = rng(seed);
  const towers = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + r() * 0.08;
    const d = 175 + r() * 45;
    const x = Math.cos(a) * d * 1.15;
    const z = Math.sin(a) * d;
    if (Math.abs(z) < 60) continue; // the road's vanishing points stay open
    towers.push({ x, z, width: 14 + r() * 16, depth: 14 + r() * 12, height: 20 + r() * 55, tint: Math.floor(r() * 5) });
  }
  return towers;
}

/**
 * Traffic signal poles. Traffic keeps left: the north half (z < 0)
 * drives towards +x, the south half towards -x. Each signal stands on
 * the left kerb before the crossing and faces its oncoming traffic.
 */
export function signalPoles() {
  const poles = [];
  for (const x of CROSSINGS) {
    poles.push({ x: x - CROSSING_WIDTH / 2 - 1.2, z: -(STREET.roadWidth / 2 + 0.55), rotY: -Math.PI / 2 });
    poles.push({ x: x + CROSSING_WIDTH / 2 + 1.2, z: STREET.roadWidth / 2 + 0.55, rotY: Math.PI / 2 });
  }
  return poles;
}

/** Location footprints plus filler lots: for overlap checks. */
export function allFootprints(lots = frontageLots()) {
  return [...LOCATIONS.map(footprint), ...lots.map(lotFootprint)];
}

export { footprintsOverlap };

/** Centre (x, z) of a building body whose front stands on the building line, extending away from the road. */
export function bodyCenter(x, side, depth) {
  return { x, z: side * (FRONT_Z + depth / 2) };
}
