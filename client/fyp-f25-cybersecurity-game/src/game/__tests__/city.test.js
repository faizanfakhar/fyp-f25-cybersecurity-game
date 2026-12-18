import { describe, expect, it } from "vitest";
import {
  frontageLots, lotFootprint, backBlocks, skyline, signalPoles, allFootprints, footprintsOverlap,
  CROSSINGS, CROSSING_WIDTH, PARKED_CARS, CAR_LENGTH, FRONT_Z, BOUNDS, BACK_LANE, BACK_BLOCK_Z, rng,
} from "../scenes/city/cityPlan";
import { LOCATIONS, LAMP_XS, footprint, STREET } from "../scenes/cityLayout";
import { boxProjectUVs, repeatFor } from "../render/uv";
import { isPbrQuality, materialKey } from "../render/materials";
import { lightingFor } from "../render/environment";

describe("city plan", () => {
  const lots = frontageLots();

  it("is deterministic", () => {
    expect(frontageLots()).toEqual(lots);
    const a = rng(5);
    const b = rng(5);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });

  it("fills the gaps with filler buildings that never overlap a location or each other", () => {
    expect(lots.length).toBeGreaterThan(12);
    const all = allFootprints(lots);
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) expect(footprintsOverlap(all[i], all[j]), `${i}/${j}`).toBe(false);
    }
  });

  it("keeps a 2 m alley between filler buildings and every location", () => {
    for (const lot of lots) {
      const f = lotFootprint(lot);
      for (const loc of LOCATIONS.filter((l) => l.side === lot.side)) {
        const g = footprint(loc);
        const gap = Math.max(g.minX - f.maxX, f.minX - g.maxX);
        expect(gap, `${lot.id} vs ${loc.id}`).toBeGreaterThanOrEqual(1.99);
      }
    }
  });

  it("puts every filler front on the building line and gives shop-houses a sign", () => {
    for (const lot of lots) {
      const f = lotFootprint(lot);
      expect(Math.min(Math.abs(f.minZ), Math.abs(f.maxZ))).toBeCloseTo(FRONT_Z);
      expect(lot.width).toBeGreaterThanOrEqual(7);
      expect(lot.floors).toBeGreaterThanOrEqual(2);
      if (lot.style === "shophouse") expect(lot.sign).toBeTruthy();
    }
  });

  it("keeps crossings clear of parked cars and signal poles clear of lamps", () => {
    for (const x of CROSSINGS) {
      for (const car of PARKED_CARS) {
        expect(Math.abs(car.x - x), `car ${car.x} at crossing ${x}`).toBeGreaterThan(CROSSING_WIDTH / 2 + CAR_LENGTH / 2);
      }
    }
    for (const p of signalPoles()) {
      for (const lx of LAMP_XS) expect(Math.hypot(p.x - lx, Math.abs(p.z) - (STREET.roadWidth / 2 + 0.6))).toBeGreaterThan(1);
    }
  });

  it("puts the background behind the walkable area", () => {
    expect(BACK_LANE.near).toBeGreaterThan(36); // behind the deepest location (the plant ends at 36)
    for (const b of backBlocks()) expect(Math.abs(b.z) - b.depth / 2).toBeGreaterThanOrEqual(BACK_BLOCK_Z - 0.01);
    expect(BACK_BLOCK_Z).toBeGreaterThan(BOUNDS.z);
    for (const t of skyline()) expect(Math.hypot(t.x, t.z)).toBeGreaterThan(150);
  });
});

describe("render helpers", () => {
  it("projects UVs in metres along each face's main axis", () => {
    // A floor vertex, a +X wall vertex and a +Z wall vertex.
    const pos = [2, 0, 3, 5, 1.5, -4, 1, 2, 7];
    const nor = [0, 1, 0, 1, 0, 0, 0, 0, 1];
    expect([...boxProjectUVs(pos, nor)]).toEqual([2, 3, 4, 1.5, 1, 2]);
    expect([...boxProjectUVs(pos, nor, 0.5)]).toEqual([1, 1.5, 2, 0.75, 0.5, 1]);
    // Opposite faces are not mirrored: -X wall uses +z, -Z wall uses -x.
    expect([...boxProjectUVs([0, 1, 3, 2, 1, 0], [-1, 0, 0, 0, 0, -1])]).toEqual([3, 1, -2, 1]);
    expect(repeatFor(2)).toBe(0.5);
    expect(repeatFor(2, 2)).toBe(0.25);
  });

  it("uses PBR materials on medium and high only, with stable cache keys", () => {
    expect(isPbrQuality({ id: "high" })).toBe(true);
    expect(isPbrQuality({ id: "medium" })).toBe(true);
    expect(isPbrQuality({ id: "low" })).toBe(false);
    expect(isPbrQuality({ id: "phone" })).toBe(false);
    expect(materialKey({ rough: 0.5, color: 1, surface: undefined })).toBe(materialKey({ color: 1, rough: 0.5 }));
    expect(materialKey({ color: 1 })).not.toBe(materialKey({ color: 2 }));
  });

  it("lights Lambert scenes more than PBR scenes (no environment light there)", () => {
    expect(lightingFor(false, false).hemi).toBeGreaterThan(lightingFor(false, true).hemi);
    expect(lightingFor(true, false).hemi).toBeGreaterThan(lightingFor(true, true).hemi);
    expect(lightingFor(false, true).fog).toBeDefined();
  });
});

import { packRows, colorsFor } from "../scenes/city/signs";
import { buildFacade, LOCATION_STYLE } from "../scenes/city/facades";

describe("sign atlas packing", () => {
  it("places every rect inside the width without overlaps", () => {
    const rects = [300, 900, 1200, 150, 700, 2048].map((w, i) => ({ w, h: 40 + i * 10 }));
    const { places, height } = packRows(rects, 2048);
    rects.forEach((r, i) => {
      expect(places[i].x + r.w).toBeLessThanOrEqual(2048);
      expect(places[i].y + r.h).toBeLessThanOrEqual(height);
      for (let j = 0; j < i; j++) {
        const a = places[i], b = places[j];
        const overlap = a.x < b.x + rects[j].w && b.x < a.x + r.w && a.y < b.y + rects[j].h && b.y < a.y + r.h;
        expect(overlap).toBe(false);
      }
    });
  });
  it("gives every sign style a colour set", () => {
    for (const s of ["cafe", "bank", "shop", "warning"]) expect(colorsFor(s, "Abc")).toHaveLength(3);
  });
});

describe("façades", () => {
  it("builds every location style with parts and a named sign", () => {
    for (const [id, style] of Object.entries(LOCATION_STYLE)) {
      const f = buildFacade({ style, width: 20, depth: 14, height: 12, name: id, tint: 0, seed: 1 });
      expect(f.parts.length).toBeGreaterThan(10);
      if (id !== "home") expect(f.signs.length).toBeGreaterThan(0);
    }
  });
  it("keeps colliders off the doorway (local x 0)", () => {
    for (const style of Object.values(LOCATION_STYLE)) {
      const f = buildFacade({ style, width: 20, depth: 14, height: 12, name: "x", tint: 0, seed: 1 });
      for (const c of f.colliders) expect(Math.abs(c.x) - c.w / 2).toBeGreaterThan(1);
    }
  });
});

import { bodyCenter, FRONT_Z as FZ } from "../scenes/city/cityPlan";
import { SPAWN, LOCATIONS as LOCS } from "../scenes/cityLayout";

describe("building colliders", () => {
  it("sit behind the building line, never over the pavement or spawn", () => {
    for (const side of [-1, 1]) {
      const c = bodyCenter(0, side, 14);
      expect(Math.abs(c.z) - 7).toBeCloseTo(FZ);
    }
    for (const loc of LOCS) {
      const c = bodyCenter(loc.x, loc.side, loc.depth);
      const nearZ = Math.abs(c.z) - loc.depth / 2;
      expect(nearZ).toBeGreaterThanOrEqual(FZ - 1e-9);
    }
    expect(Math.abs(SPAWN.z)).toBeLessThan(FZ);
  });
});

import { dressRoom, styleFor } from "../scenes/interiors/shell";

describe("interior dressing", () => {
  const room = { id: "bank", size: { w: 20, d: 14, h: 4.2 }, wall: 0xffffff, trim: 0x047857 };
  it("keeps the doorway clear and puts the EXIT sign over it", () => {
    const { parts, signs } = dressRoom(room, { wallT: 0.3, doorW: 2.4 });
    const front = parts.filter((p) => p.at[2] > 6.5 && p.at[1] < 2.5 && p.size[1] > 0.5);
    for (const p of front) expect(Math.abs(p.at[0]) + 0.001).toBeGreaterThanOrEqual(1.2); // only beside the door
    expect(signs[0].style).toBe("exit");
    expect(Math.abs(signs[0].at[0])).toBeLessThan(0.01);
  });
  it("stays inside the room and adds two lights", () => {
    const { parts, ceiling, lights } = dressRoom(room);
    for (const p of [...parts, ...ceiling]) {
      expect(Math.abs(p.at[0])).toBeLessThanOrEqual(10);
      expect(Math.abs(p.at[2])).toBeLessThanOrEqual(7);
      expect(p.at[1]).toBeLessThanOrEqual(4.2);
    }
    expect(lights).toHaveLength(2);
  });
  it("has a style for every location and a default", () => {
    for (const id of ["home", "mail", "bank", "office", "hospital", "plant", "unknown"]) expect(styleFor(id).floor).toBeTruthy();
  });
});
