import { describe, it, expect, vi } from "vitest";
import { createEventBus } from "../engine/EventBus";
import { EVENTS } from "../engine/events";
import { detectQuality, resolveQuality, isIntegratedGpu, QUALITY_PRESETS } from "../engine/quality";
import { LOCATIONS, footprint, footprintsOverlap, doorPosition, SPAWN, PAVEMENT_EDGE } from "../scenes/cityLayout";

describe("EventBus", () => {
  it("delivers, unsubscribes and fires once", () => {
    const bus = createEventBus();
    const a = vi.fn();
    const off = bus.on("x", a);
    bus.emit("x", 1, 2);
    expect(a).toHaveBeenCalledWith(1, 2);
    off();
    bus.emit("x");
    expect(a).toHaveBeenCalledTimes(1);

    const b = vi.fn();
    bus.once("y", b);
    bus.emit("y");
    bus.emit("y");
    expect(b).toHaveBeenCalledTimes(1);
    expect(bus.listenerCount("y")).toBe(0);
  });

  it("lets a handler unsubscribe during emit", () => {
    const bus = createEventBus();
    const second = vi.fn();
    const off = bus.on("z", () => off());
    bus.on("z", second);
    bus.emit("z");
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("has unique event names", () => {
    const names = Object.values(EVENTS);
    expect(new Set(names).size).toBe(names.length);
  });
});

describe("quality", () => {
  it("picks low on touch devices", () => {
    expect(detectQuality({ isTouch: true, deviceMemory: 16, cores: 16 })).toBe("low");
  });

  it("picks by memory and cores", () => {
    expect(detectQuality({ deviceMemory: 4, cores: 4 })).toBe("low");
    expect(detectQuality({ deviceMemory: 4, cores: 8 })).toBe("medium");
    expect(detectQuality({ deviceMemory: 8, cores: 8 })).toBe("high");
    expect(detectQuality({ cores: 12 })).toBe("high"); // Safari/Firefox hide deviceMemory
    expect(detectQuality({})).toBe("medium");
  });

  it("auto-picks low on an integrated GPU (PBR presets are too slow there)", () => {
    const strong = { deviceMemory: 8, cores: 12 };
    expect(detectQuality({ ...strong, gpu: "ANGLE (NVIDIA, NVIDIA GeForce RTX 3060)" })).toBe("high");
    expect(detectQuality({ ...strong, gpu: "ANGLE (Intel, ANGLE Metal Renderer: Intel(R) UHD Graphics 630)" })).toBe("low");
    expect(detectQuality({ ...strong, gpu: "Mali-G78" })).toBe("low");
    expect(detectQuality({ deviceMemory: 4, cores: 4, gpu: "Intel(R) Iris(R) Xe Graphics" })).toBe("low");
    expect(detectQuality({ ...strong, gpu: "ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)" })).toBe("high");
    expect(detectQuality({ ...strong })).toBe("high"); // unknown GPU: trust memory and cores
    expect(isIntegratedGpu("Intel(R) Iris(R) Xe Graphics")).toBe(true);
    expect(isIntegratedGpu("AMD Radeon RX 6600")).toBe(false);
    expect(isIntegratedGpu(null)).toBe(false);
  });

  it("explicit settings win over detection and clamp pixel ratio", () => {
    const q = resolveQuality("high", { isTouch: true, devicePixelRatio: 3 });
    expect(q.id).toBe("high");
    expect(q.pixelRatio).toBe(QUALITY_PRESETS.high.maxPixelRatio);
    expect(resolveQuality("auto", { isTouch: true, devicePixelRatio: 3 }).pixelRatio).toBe(1);
    expect(resolveQuality("low", { devicePixelRatio: 0.5 }).pixelRatio).toBe(0.5);
  });

  it("only high quality casts shadows", () => {
    expect(QUALITY_PRESETS.low.shadows).toBe(false);
    expect(QUALITY_PRESETS.medium.shadows).toBe(false);
    expect(QUALITY_PRESETS.high.shadows).toBe(true);
  });
});

describe("city layout", () => {
  it("has the 7 GAME_PLAN locations in unlock order", () => {
    expect(LOCATIONS.map((l) => l.id)).toEqual(["home", "street", "mail", "bank", "office", "hospital", "plant"]);
  });

  it("no two buildings overlap", () => {
    for (let i = 0; i < LOCATIONS.length; i++) {
      for (let j = i + 1; j < LOCATIONS.length; j++) {
        expect(footprintsOverlap(footprint(LOCATIONS[i]), footprint(LOCATIONS[j]))).toBe(false);
      }
    }
  });

  it("doors face the road, behind the pavement", () => {
    for (const loc of LOCATIONS) {
      const d = doorPosition(loc);
      expect(Math.sign(d.z)).toBe(loc.side);
      expect(Math.abs(d.z)).toBeGreaterThan(PAVEMENT_EDGE);
    }
  });

  it("spawns the player on the pavement, outside every building", () => {
    expect(Math.abs(SPAWN.z)).toBeLessThan(PAVEMENT_EDGE);
    const p = { minX: SPAWN.x, maxX: SPAWN.x, minZ: SPAWN.z, maxZ: SPAWN.z };
    for (const loc of LOCATIONS) expect(footprintsOverlap(footprint(loc), p)).toBe(false);
  });
});
