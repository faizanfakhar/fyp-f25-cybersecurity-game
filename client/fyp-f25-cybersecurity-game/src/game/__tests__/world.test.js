import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  pickInteractable,
  promptText,
  InteractionRegistry,
  DEFAULT_RADIUS,
} from "../systems/interaction";
import {
  PHASE,
  initialTransition,
  startTransition,
  sceneSwitched,
  transitionDone,
  resolveDoor,
  exitSpawn,
  onPad,
} from "../systems/transitions";
import { createNpc, stepNpc, isCulled, pavementLoop, followStep } from "../systems/npc";
import { locomotionWeights, playbackRate } from "../systems/animationBlend";
import { LOCATIONS, doorPosition, locationById, locationBySceneKey } from "../scenes/cityLayout";
import { useWorldStore, DEFAULT_UNLOCKED } from "../store/worldStore";
import { usePhoneStore, unreadCount } from "../store/phoneStore";

const at = (x, z, y = 1) => ({ x, y, z });
const item = (id, x, z, extra = {}) => ({ id, label: id, position: at(x, z), ...extra });

describe("interaction picker", () => {
  it("returns null when nothing is in range", () => {
    expect(pickInteractable(at(0, 0), [item("a", 5, 0)])).toBeNull();
  });

  it("picks the nearest object in range", () => {
    const got = pickInteractable(at(0, 0), [item("far", 1.5, 0), item("near", 0.5, 0)]);
    expect(got.id).toBe("near");
  });

  it("respects each object's own radius", () => {
    const items = [item("small", 1, 0, { radius: 0.5 }), item("big", 2.5, 0, { radius: 3 })];
    expect(pickInteractable(at(0, 0), items).id).toBe("big");
  });

  it("uses the default radius when none is given", () => {
    expect(pickInteractable(at(0, 0), [item("a", DEFAULT_RADIUS - 0.01, 0)])?.id).toBe("a");
    expect(pickInteractable(at(0, 0), [item("a", DEFAULT_RADIUS + 0.01, 0)])).toBeNull();
  });

  it("skips disabled objects", () => {
    const items = [item("off", 0.3, 0, { enabled: false }), item("on", 1, 0)];
    expect(pickInteractable(at(0, 0), items).id).toBe("on");
  });

  it("ignores objects on another floor", () => {
    const high = { id: "up", label: "up", position: { x: 0.5, y: 6, z: 0 } };
    expect(pickInteractable(at(0, 0), [high])).toBeNull();
  });

  it("prefers what the player faces over a slightly closer object behind", () => {
    const items = [item("behind", 0, -0.8), item("ahead", 0, 1.2)];
    const got = pickInteractable(at(0, 0), items, { facing: { x: 0, z: 1 } });
    expect(got.id).toBe("ahead");
  });

  it("keeps the current target on a near tie (no flicker)", () => {
    const items = [item("a", 1.0, 0), item("b", -1.05, 0)];
    expect(pickInteractable(at(0, 0), items).id).toBe("a");
    expect(pickInteractable(at(0, 0), items, { currentId: "b" }).id).toBe("b");
  });

  it("builds the prompt text from verb and label", () => {
    expect(promptText({ label: "laptop" })).toBe("Inspect laptop");
    expect(promptText({ label: "teller", verb: "Talk to" })).toBe("Talk to teller");
    expect(promptText(null)).toBe("");
  });
});

describe("InteractionRegistry", () => {
  it("fires onChange only when the target changes", () => {
    const onChange = vi.fn();
    const reg = new InteractionRegistry(onChange);
    reg.register(item("laptop", 1, 0));
    reg.update(at(0, 0));
    reg.update(at(0.1, 0));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ id: "laptop" }));
    reg.update(at(10, 0));
    expect(onChange).toHaveBeenCalledTimes(2);
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it("clears the prompt when the current object is removed", () => {
    const onChange = vi.fn();
    const reg = new InteractionRegistry(onChange);
    const off = reg.register(item("usb", 0.5, 0));
    reg.update(at(0, 0));
    off();
    expect(reg.current).toBeNull();
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it("requires an id", () => {
    expect(() => new InteractionRegistry().register({ label: "x" })).toThrow();
  });
});

describe("scene transitions", () => {
  it("runs idle → fadingOut → fadingIn → idle", () => {
    let s = initialTransition();
    const r = startTransition(s, { from: "CityScene", to: "HomeScene" });
    expect(r.ok).toBe(true);
    s = r.state;
    expect(s).toEqual({ phase: PHASE.FADING_OUT, from: "CityScene", to: "HomeScene" });
    s = sceneSwitched(s);
    expect(s.phase).toBe(PHASE.FADING_IN);
    s = transitionDone(s);
    expect(s).toEqual(initialTransition());
  });

  it("refuses a second transition while one is running", () => {
    const first = startTransition(initialTransition(), { from: "A", to: "B" }).state;
    const second = startTransition(first, { from: "A", to: "C" });
    expect(second).toMatchObject({ ok: false, reason: "busy" });
    expect(second.state).toBe(first);
  });

  it("refuses a transition without a target", () => {
    expect(startTransition(initialTransition(), { from: "A" })).toMatchObject({ ok: false, reason: "no-target" });
  });

  it("ignores out-of-order steps", () => {
    const idle = initialTransition();
    expect(sceneSwitched(idle)).toBe(idle);
    expect(transitionDone(idle)).toBe(idle);
  });
});

describe("door routing", () => {
  const home = locationById("home");
  const bank = locationById("bank");
  const cafe = locationById("street");

  it("enters an unlocked location's scene", () => {
    expect(resolveDoor(home, ["home", "street"])).toEqual({ type: "enter", sceneKey: "HomeScene", locationId: "home" });
  });

  it("reports a locked location with a message", () => {
    const r = resolveDoor(bank, ["home", "street"]);
    expect(r.type).toBe("locked");
    expect(r.message).toMatch(/SecureBank is locked/);
  });

  it("does nothing for a building without an interior", () => {
    expect(resolveDoor(cafe, ["street"])).toEqual({ type: "none" });
  });

  it("every enterable location has a unique scene key", () => {
    const keys = LOCATIONS.map((l) => l.sceneKey).filter(Boolean);
    expect(keys).toHaveLength(6);
    expect(new Set(keys).size).toBe(6);
    for (const k of keys) expect(locationBySceneKey(k).sceneKey).toBe(k);
  });

  it("places the player outside the door, off the pad, facing the road", () => {
    for (const loc of LOCATIONS.filter((l) => l.sceneKey)) {
      const door = doorPosition(loc);
      const spawn = exitSpawn(door, loc.side);
      expect(spawn.x).toBe(door.x);
      // On the road side of the front wall...
      expect(Math.sign(door.z - spawn.z)).toBe(loc.side);
      // ...and not on the door pad (1.6 m out, radius 1.1), or it would re-enter.
      const pad = { x: door.x, z: door.z - loc.side * 1.6 };
      expect(onPad(spawn, pad, 1.1)).toBe(false);
    }
  });

  it("onPad uses XZ distance", () => {
    expect(onPad({ x: 0, z: 1 }, { x: 0, z: 0 }, 1.1)).toBe(true);
    expect(onPad({ x: 0, z: 1.2 }, { x: 0, z: 0 }, 1.1)).toBe(false);
  });
});

describe("NPC paths", () => {
  const square = pavementLoop(0, 10, 0, 2);

  it("walks towards the next waypoint at its speed", () => {
    const n = stepNpc(createNpc(square, { speed: 2 }), 1);
    expect(n.x).toBeCloseTo(2);
    expect(n.z).toBeCloseTo(0);
    expect(n.moving).toBe(true);
  });

  it("carries leftover distance past a corner", () => {
    const n = stepNpc(createNpc(square, { speed: 1 }), 11);
    expect(n.x).toBeCloseTo(10);
    expect(n.z).toBeCloseTo(1);
  });

  it("waits at a waypoint that asks for it", () => {
    const pts = [{ x: 0, z: 0 }, { x: 1, z: 0, wait: 2 }];
    let n = stepNpc(createNpc(pts, { speed: 1 }), 1.5);
    expect(n.x).toBeCloseTo(1);
    expect(n.moving).toBe(false);
    n = stepNpc(n, 1);
    expect(n.x).toBeCloseTo(1);
    n = stepNpc(n, 1.5);
    expect(n.x).toBeLessThan(1);
  });

  it("loops back to the start", () => {
    let n = createNpc(square, { speed: 1 });
    for (let i = 0; i < 24; i++) n = stepNpc(n, 1); // perimeter is 24 m
    expect(n.x).toBeCloseTo(0);
    expect(n.z).toBeCloseTo(0);
  });

  it("is culled when far from the player", () => {
    const n = createNpc(square);
    expect(isCulled(n, { x: 0, z: 0 })).toBe(false);
    expect(isCulled(n, { x: 500, z: 0 })).toBe(true);
  });

  it("needs at least two points", () => {
    expect(() => createNpc([{ x: 0, z: 0 }])).toThrow();
  });
});

describe("locomotion blending", () => {
  const anchors = { walk: 4.5, run: 8 };
  const sum = (w) => w.idle + w.walk + w.run;

  it("is pure idle at rest, pure walk and run at their speeds", () => {
    expect(locomotionWeights(0, anchors)).toEqual({ idle: 1, walk: 0, run: 0 });
    expect(locomotionWeights(4.5, anchors)).toEqual({ idle: 0, walk: 1, run: 0 });
    expect(locomotionWeights(9, anchors)).toEqual({ idle: 0, walk: 0, run: 1 });
  });

  it("cross-fades and always sums to 1", () => {
    for (const s of [0.5, 2, 4, 5, 6.5, 7.9]) expect(sum(locomotionWeights(s, anchors))).toBeCloseTo(1);
    const mid = locomotionWeights(6.25, anchors);
    expect(mid.walk).toBeCloseTo(0.5);
    expect(mid.run).toBeCloseTo(0.5);
  });

  it("scales clip playback to the speed, within limits", () => {
    expect(playbackRate(4.5, 4.5)).toBe(1);
    expect(playbackRate(100, 4.5)).toBe(1.6);
    expect(playbackRate(0, 4.5)).toBe(1);
  });
});

describe("world and phone stores", () => {
  beforeEach(() => {
    useWorldStore.getState().reset();
    usePhoneStore.getState().reset();
  });

  it("starts with Home and the Street unlocked", () => {
    expect(useWorldStore.getState().unlocked).toEqual([...DEFAULT_UNLOCKED]);
    expect(DEFAULT_UNLOCKED).toEqual(["home", "street"]);
  });

  it("unlocks a location once", () => {
    const { unlock } = useWorldStore.getState();
    unlock("mail");
    unlock("mail");
    expect(useWorldStore.getState().unlocked).toEqual(["home", "street", "mail"]);
  });

  it("only clears the toast it was asked to", () => {
    const s = useWorldStore.getState();
    s.showToast("one");
    const first = useWorldStore.getState().toast.id;
    s.showToast("two");
    s.clearToast(first);
    expect(useWorldStore.getState().toast.text).toBe("two");
  });

  it("shows an unread badge until the app is opened", () => {
    expect(unreadCount(usePhoneStore.getState().notifications)).toBe(1);
    usePhoneStore.getState().notify({ app: "calls", from: "Unknown", text: "Missed call" });
    expect(unreadCount(usePhoneStore.getState().notifications)).toBe(2);
    usePhoneStore.getState().openApp("messages");
    const n = usePhoneStore.getState().notifications;
    expect(unreadCount(n, "messages")).toBe(0);
    expect(unreadCount(n, "calls")).toBe(1);
  });

  it("closing the phone returns to its home screen", () => {
    const p = usePhoneStore.getState();
    p.setOpen(true);
    p.openApp("map");
    p.setOpen(false);
    expect(usePhoneStore.getState()).toMatchObject({ open: false, app: null });
  });
});

describe("follower NPC (tailgater)", () => {
  it("walks toward the target and stops a step behind, facing it", () => {
    let npc = { x: 0, z: 0, heading: 0 };
    npc = followStep(npc, { x: 0, z: 10 }, 1, { speed: 2, keep: 1.4 });
    expect(npc).toMatchObject({ x: 0, z: 2, moving: true });
    expect(npc.heading).toBeCloseTo(0);
    for (let i = 0; i < 20; i += 1) npc = followStep(npc, { x: 0, z: 10 }, 1, { speed: 2, keep: 1.4 });
    expect(npc.z).toBeCloseTo(8.6);
    expect(npc.moving).toBe(false);
  });

  it("never overshoots on a big step and turns to face a target on the side", () => {
    const npc = followStep({ x: 0, z: 0 }, { x: 3, z: 0 }, 10, { speed: 2, keep: 1 });
    expect(npc.x).toBeCloseTo(2);
    expect(npc.heading).toBeCloseTo(Math.PI / 2);
  });
});
