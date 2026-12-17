import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { STEPS, advance, needsTutorial, introShots, INTRO_CAPTIONS } from "../systems/tutorial";
import { useTutorialStore } from "../store/tutorialStore";

describe("tutorial rules", () => {
  it("new players get it; returning players and finished/skipped devices don't", () => {
    expect(needsTutorial({ stored: null, stars: {} })).toBe(true);
    expect(needsTutorial({ stored: null, stars: undefined })).toBe(true);
    expect(needsTutorial({ stored: null, stars: { "home-parcel-smish": 3 } })).toBe(false);
    expect(needsTutorial({ stored: "done", stars: {} })).toBe(false);
    expect(needsTutorial({ stored: "skipped", stars: {} })).toBe(false);
  });

  it("steps advance only on their own event", () => {
    expect(advance(0, { type: "moved", distance: 1 })).toBe(0);
    expect(advance(0, { type: "moved", distance: 5 })).toBe(1);
    expect(advance(1, { type: "location", id: "mail" })).toBe(1);
    expect(advance(1, { type: "location", id: "home" })).toBe(2);
    expect(advance(2, { type: "phone" })).toBe(2);
    expect(advance(2, { type: "interact" })).toBe(3);
    expect(advance(3, { type: "phone" })).toBe(4);
    expect(advance(4, { type: "encounter-done" })).toBe(STEPS.length);
    expect(advance(null, { type: "phone" })).toBe(null);
  });

  it("has 3–4 captions and one shot per caption", () => {
    expect(INTRO_CAPTIONS.length).toBeGreaterThanOrEqual(3);
    expect(INTRO_CAPTIONS.length).toBeLessThanOrEqual(4);
    expect(introShots({ x: -70, z: 12 })).toHaveLength(INTRO_CAPTIONS.length);
  });
});

describe("tutorialStore", () => {
  beforeEach(() => {
    const data = new Map();
    globalThis.window = {
      localStorage: { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)) },
    };
    useTutorialStore.getState().reset();
  });

  it("decides once, and finishing remembers it on this device", () => {
    const t = () => useTutorialStore.getState();
    t().decide({});
    t().decide({ x: 3 }); // ignored: already decided
    expect(t().wanted).toBe(true);
    t().startSteps();
    for (const e of [
      { type: "moved", distance: 9 },
      { type: "location", id: "home" },
      { type: "interact" },
      { type: "phone" },
      { type: "encounter-done" },
    ]) t().observe(e);
    expect(t().step).toBe(null);
    expect(t().finished).toBe(true);
    t().reset();
    t().decide({});
    expect(t().wanted).toBe(false);
  });

  it("skip stops it and is remembered", () => {
    const t = () => useTutorialStore.getState();
    t().decide({});
    t().startSteps();
    t().skip();
    expect(t().step).toBe(null);
    t().reset();
    t().decide({});
    expect(t().wanted).toBe(false);
  });
});

afterAll(() => {
  delete globalThis.window;
});

describe("tutorial memory per account", async () => {
  const { storageKey, STORAGE_KEY } = await import("../systems/tutorial");
  const { useTutorialStore } = await import("../store/tutorialStore");

  it("keys the memory by uid", () => {
    expect(storageKey("u1")).toBe(`${STORAGE_KEY}:u1`);
    expect(storageKey(null)).toBe(STORAGE_KEY);
  });

  it("a new account on a device that finished the intro still gets it", () => {
    const store = new Map([[`${STORAGE_KEY}:old`, "done"]]);
    globalThis.window = globalThis.window ?? {};
    const saved = window.localStorage;
    window.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
    try {
      const t = useTutorialStore.getState();
      t.setOwner("old");
      t.reset();
      useTutorialStore.getState().decide({});
      expect(useTutorialStore.getState().wanted).toBe(false);
      t.setOwner("new");
      t.reset();
      useTutorialStore.getState().decide({});
      expect(useTutorialStore.getState().wanted).toBe(true);
    } finally {
      window.localStorage = saved;
    }
  });
});
