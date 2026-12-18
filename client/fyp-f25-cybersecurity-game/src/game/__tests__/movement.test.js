import { describe, it, expect } from "vitest";
import {
  moveDirection,
  moveVelocity,
  facingAngle,
  lerpAngle,
  applyLook,
  cameraOffset,
  damp,
  WALK_SPEED,
  RUN_SPEED,
  PITCH_MIN,
  PITCH_MAX,
} from "../player/movement";

const keys = (over = {}) => ({ forward: false, back: false, left: false, right: false, ...over });
const close = (a, b) => expect(a).toBeCloseTo(b, 6);

describe("moveDirection", () => {
  it("is zero with no keys, or opposing keys", () => {
    expect(moveDirection(keys(), 0)).toEqual({ x: 0, z: 0 });
    expect(moveDirection(keys({ forward: true, back: true }), 1)).toEqual({ x: 0, z: 0 });
    expect(moveDirection(keys({ left: true, right: true }), 1)).toEqual({ x: 0, z: 0 });
  });

  it("W moves away from the camera (-Z at yaw 0)", () => {
    const d = moveDirection(keys({ forward: true }), 0);
    close(d.x, 0);
    close(d.z, -1);
  });

  it("D strafes right (+X at yaw 0), A strafes left", () => {
    const r = moveDirection(keys({ right: true }), 0);
    close(r.x, 1);
    close(r.z, 0);
    const l = moveDirection(keys({ left: true }), 0);
    close(l.x, -1);
  });

  it("rotates with the camera: yaw 90° makes W go -X", () => {
    const d = moveDirection(keys({ forward: true }), Math.PI / 2);
    close(d.x, -1);
    close(d.z, 0);
  });

  it("yaw 180° (camera on -Z) makes W go +Z", () => {
    const d = moveDirection(keys({ forward: true }), Math.PI);
    close(d.x, 0);
    close(d.z, 1);
  });

  it("diagonals are normalised, not faster", () => {
    const d = moveDirection(keys({ forward: true, right: true }), 0.7);
    close(Math.hypot(d.x, d.z), 1);
  });
});

describe("moveVelocity", () => {
  it("uses walk and run speeds", () => {
    const w = moveVelocity(keys({ forward: true }), 0, false);
    close(Math.hypot(w.x, w.z), WALK_SPEED);
    const r = moveVelocity(keys({ forward: true }), 0, true);
    close(Math.hypot(r.x, r.z), RUN_SPEED);
  });
});

describe("facing and angles", () => {
  it("facingAngle points a +Z model along the direction", () => {
    close(facingAngle({ x: 0, z: 1 }), 0);
    close(facingAngle({ x: 1, z: 0 }), Math.PI / 2);
  });

  it("lerpAngle takes the short way round", () => {
    const from = Math.PI - 0.1;
    const to = -Math.PI + 0.1;
    const mid = lerpAngle(from, to, 0.5);
    close(Math.abs(mid), Math.PI);
  });

  it("damp is 0 at dt 0 and approaches 1", () => {
    expect(damp(10, 0)).toBe(0);
    expect(damp(10, 10)).toBeGreaterThan(0.999);
  });
});

describe("applyLook", () => {
  it("mouse right turns the camera right (yaw decreases)", () => {
    const next = applyLook({ yaw: 0, pitch: 0 }, 100, 0);
    expect(next.yaw).toBeLessThan(0);
  });

  it("clamps pitch and honours invertY and sensitivity", () => {
    expect(applyLook({ yaw: 0, pitch: 0 }, 0, 1e6).pitch).toBe(PITCH_MAX);
    expect(applyLook({ yaw: 0, pitch: 0 }, 0, -1e6).pitch).toBe(PITCH_MIN);
    const normal = applyLook({ yaw: 0, pitch: 0.2 }, 0, 10);
    const inverted = applyLook({ yaw: 0, pitch: 0.2 }, 0, 10, 1, true);
    expect(normal.pitch).toBeGreaterThan(0.2);
    expect(inverted.pitch).toBeLessThan(0.2);
    const fast = applyLook({ yaw: 0, pitch: 0 }, 10, 0, 2);
    const slow = applyLook({ yaw: 0, pitch: 0 }, 10, 0, 1);
    close(fast.yaw, slow.yaw * 2);
  });
});

describe("cameraOffset", () => {
  it("sits behind the player on +Z at yaw 0 and keeps the distance", () => {
    const o = cameraOffset(0, 0.4, 6);
    close(o.x, 0);
    expect(o.z).toBeGreaterThan(0);
    close(Math.hypot(o.x, o.y, o.z), 6);
  });

  it("is opposite to the forward direction", () => {
    const yaw = 1.2;
    const o = cameraOffset(yaw, 0, 1);
    const f = moveDirection(keys({ forward: true }), yaw);
    close(o.x, -f.x);
    close(o.z, -f.z);
  });
});

import { CANOPY, occludingCanopies, segmentNearPoint } from "../player/occlusion";

describe("tree canopies blocking the camera", () => {
  const head = { x: 0, y: 2.4, z: 7 };

  it("segment-to-point distance clamps to the segment's ends", () => {
    const a = { x: 0, y: 0, z: 0 };
    const b = { x: 10, y: 0, z: 0 };
    expect(segmentNearPoint(a, b, { x: 5, y: 1, z: 0 }, 1)).toBe(true);
    expect(segmentNearPoint(a, b, { x: 5, y: 1.1, z: 0 }, 1)).toBe(false);
    expect(segmentNearPoint(a, b, { x: 11.5, y: 0, z: 0 }, 1)).toBe(false); // past the end
    expect(segmentNearPoint(a, a, { x: 0.5, y: 0, z: 0 }, 1)).toBe(true); // zero-length segment
  });

  it("hides the canopy between the camera and the player, not the others", () => {
    const trees = [
      { x: 0, z: 4, scale: 1 }, // on the view line, under a raised camera
      { x: 12, z: 4, scale: 1 }, // further down the street
      { x: 0, z: -6, scale: 1 }, // across the road, behind the player
    ];
    const eye = { x: 0, y: 5, z: 1 }; // camera behind and above, looking at the player
    expect([...occludingCanopies(trees, eye, head)]).toEqual([0]);
  });

  it("hides a canopy the camera sits inside", () => {
    const trees = [{ x: 3, z: 6, scale: 1 }];
    const eye = { x: 3, y: CANOPY.y, z: 6 };
    expect(occludingCanopies(trees, eye, head).has(0)).toBe(true);
  });

  it("a low camera passes under the leaves", () => {
    const trees = [{ x: 0, z: 4, scale: 0.85 }];
    expect(occludingCanopies(trees, { x: 0, y: 1.8, z: 1 }, { x: 0, y: 1.8, z: 7 }).size).toBe(0);
  });
});
