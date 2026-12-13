import { describe, it, expect, beforeEach } from "vitest";
import { usePlayerStore, INITIAL_METERS } from "../store/playerStore";
import { useSettingsStore, DEFAULT_SETTINGS } from "../store/settingsStore";
import { useSessionStore, SESSION_STATUS } from "../store/sessionStore";
import { isInputActive, createPositionWriter, getSettings } from "../store/bridge";

beforeEach(() => {
  usePlayerStore.getState().reset();
  useSettingsStore.getState().resetSettings();
  useSessionStore.getState().reset();
});

describe("playerStore", () => {
  it("starts on the street with full meters", () => {
    const s = usePlayerStore.getState();
    expect(s.location).toBe("street");
    expect(s.meters).toEqual(INITIAL_METERS);
  });

  it("merges meter updates", () => {
    usePlayerStore.getState().setMeters({ privacy: 60 });
    expect(usePlayerStore.getState().meters).toEqual({ ...INITIAL_METERS, privacy: 60 });
  });

  it("reset does not share the meters object with the constant", () => {
    usePlayerStore.getState().setMeters({ bankBalance: 1 });
    usePlayerStore.getState().reset();
    expect(INITIAL_METERS.bankBalance).toBe(50000);
    expect(usePlayerStore.getState().meters.bankBalance).toBe(50000);
  });
});

describe("settingsStore", () => {
  it("has the defaults", () => {
    expect(getSettings()).toEqual({ ...DEFAULT_SETTINGS });
  });

  it("rejects unknown quality values", () => {
    useSettingsStore.getState().setQuality("ultra");
    expect(useSettingsStore.getState().quality).toBe("auto");
    useSettingsStore.getState().setQuality("low");
    expect(useSettingsStore.getState().quality).toBe("low");
  });

  it("clamps sensitivity and volume", () => {
    const s = useSettingsStore.getState();
    s.setMouseSensitivity(99);
    s.setVolume(-1);
    expect(useSettingsStore.getState().mouseSensitivity).toBe(3);
    expect(useSettingsStore.getState().volume).toBe(0);
    s.setMouseSensitivity("0.5");
    expect(useSettingsStore.getState().mouseSensitivity).toBe(0.5);
  });
});

describe("sessionStore and bridge", () => {
  it("only accepts input while playing", () => {
    expect(isInputActive()).toBe(false);
    useSessionStore.getState().setStatus(SESSION_STATUS.PLAYING);
    expect(isInputActive()).toBe(true);
    useSessionStore.getState().setStatus(SESSION_STATUS.PAUSED);
    expect(isInputActive()).toBe(false);
  });

  it("clamps load progress and records errors", () => {
    useSessionStore.getState().setLoadProgress(2);
    expect(useSessionStore.getState().loadProgress).toBe(1);
    useSessionStore.getState().fail("boom");
    expect(useSessionStore.getState()).toMatchObject({ status: SESSION_STATUS.ERROR, error: "boom" });
  });

  it("throttles position writes", () => {
    let t = 0;
    const write = createPositionWriter(5, () => t);
    expect(write({ x: 1.234, y: 0, z: 0 })).toBe(true);
    t = 100;
    expect(write({ x: 2, y: 0, z: 0 })).toBe(false);
    expect(usePlayerStore.getState().position.x).toBe(1.23);
    t = 250;
    expect(write({ x: 3, y: 0, z: 0 })).toBe(true);
    expect(write({ x: 4, y: 0, z: 0 }, true)).toBe(true);
    expect(usePlayerStore.getState().position.x).toBe(4);
  });
});
