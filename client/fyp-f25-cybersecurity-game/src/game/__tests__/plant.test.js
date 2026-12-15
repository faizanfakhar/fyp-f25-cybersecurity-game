import { describe, it, expect } from "vitest";
import { needleAngle, SWEEP } from "../scenes/kit/hmi";
import { humGain } from "../systems/ambience";

describe("analogue gauge needles", () => {
  it("sweeps 270° from min (left) to max (right) through straight up", () => {
    expect(needleAngle(0, 0, 100)).toBeCloseTo(SWEEP / 2);
    expect(needleAngle(50, 0, 100)).toBeCloseTo(0);
    expect(needleAngle(100, 0, 100)).toBeCloseTo(-SWEEP / 2);
  });

  it("pins out-of-range readings to the stops", () => {
    expect(needleAngle(-20, 0, 100)).toBeCloseTo(needleAngle(0, 0, 100));
    expect(needleAngle(9000, 0, 4000)).toBeCloseTo(needleAngle(4000, 0, 4000));
  });

  it("a drifted turbine reading turns visibly further than normal", () => {
    const normal = needleAngle(3000, 0, 4000);
    const drifted = needleAngle(3410, 0, 4000);
    expect(normal - drifted).toBeGreaterThan(0.2); // ≈ 24°, readable at a glance
  });
});

describe("plant hum", () => {
  it("follows the volume setting and stays quiet", () => {
    expect(humGain(0)).toBe(0);
    expect(humGain(1)).toBeCloseTo(0.05);
    expect(humGain(0.5)).toBeCloseTo(0.025);
    expect(humGain(4)).toBeCloseTo(0.05);
    expect(humGain(undefined)).toBe(0);
  });
});
