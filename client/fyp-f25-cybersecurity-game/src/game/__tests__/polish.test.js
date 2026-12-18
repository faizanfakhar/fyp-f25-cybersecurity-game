// Phase 10: settings, key remapping, audio rules, music, motion,
// captions, settings sync, loading tips and the study verdict.
import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import { useSettingsStore, DEFAULT_SETTINGS, sanitizeSettings, pickSettings, busGains, SETTING_KEYS } from "../store/settingsStore";
import { DEFAULT_KEYS, actionForCode, rebind, keyLabel, normalizeKeys, RESERVED } from "../player/keyBindings";
import { TRACKS, loopEvents, triad, loopSeconds, midiToHz } from "../audio/music";
import { musicFor, duckFor, stingerFor, AMBIENCE } from "../audio/AudioDirector";
import { blinkOn, flickerOn, pulse01, safeRate, MAX_FLASH_HZ } from "../systems/motion";
import { caption, captionMs, soundCaption, useCaptionStore } from "../store/captionStore";
import { changedSettings, startSettingsSync } from "../../services/settingsSync";
import { LOADING_TIPS, tipAt, randomTipIndex } from "../ui/loadingTips";
import { rootClasses } from "../../accessibility";
import { verdict } from "../../pages/admin/studyText";
import { SESSION_STATUS } from "../store/sessionStore";
import { ENCOUNTER_PHASE } from "../store/encounterStore";

beforeEach(() => {
  useSettingsStore.getState().resetSettings();
  useCaptionStore.getState().clear();
});
afterEach(() => vi.useRealTimers());

describe("key bindings", () => {
  it("maps codes to actions, with arrows always working", () => {
    expect(actionForCode(DEFAULT_KEYS, "KeyW")).toBe("forward");
    expect(actionForCode(DEFAULT_KEYS, "ArrowUp")).toBe("forward");
    expect(actionForCode(DEFAULT_KEYS, "KeyE")).toBe("interact");
    expect(actionForCode(DEFAULT_KEYS, "KeyQ")).toBe(null);
  });

  it("rebinding swaps a clashing key and refuses reserved ones", () => {
    const out = rebind(DEFAULT_KEYS, "interact", "KeyF");
    expect(out.keys.interact).toBe("KeyF");
    expect(out.swappedWith).toBe(null);
    const swap = rebind(DEFAULT_KEYS, "jump", "KeyE");
    expect(swap.keys.jump).toBe("KeyE");
    expect(swap.keys.interact).toBe("Space");
    expect(swap.swappedWith).toBe("interact");
    for (const code of ["Escape", "Tab", "ArrowUp"]) expect(rebind(DEFAULT_KEYS, "jump", code).error).toBeTruthy();
    expect(RESERVED).toContain("Escape");
    expect(rebind(DEFAULT_KEYS, "fly", "KeyF").error).toBeTruthy();
  });

  it("labels keys for people and repairs broken maps", () => {
    expect(keyLabel("KeyW")).toBe("W");
    expect(keyLabel("ShiftLeft")).toBe("Left Shift");
    expect(keyLabel("Digit3")).toBe("3");
    expect(keyLabel("Numpad8")).toBe("Num 8");
    expect(normalizeKeys(null)).toEqual(DEFAULT_KEYS);
    expect(normalizeKeys({ forward: "Escape" }).forward).toBe("KeyW");
    expect(normalizeKeys({ forward: "KeyI", back: "KeyI" })).toEqual({ ...DEFAULT_KEYS, forward: "KeyI" });
  });

  it("the store binds keys and reports swaps", () => {
    const s = useSettingsStore.getState();
    expect(s.bindKey("phone", "KeyE")).toEqual({ swappedWith: "interact" });
    expect(useSettingsStore.getState().keys.interact).toBe("KeyP");
    expect(s.bindKey("phone", "Escape").error).toBeTruthy();
    s.resetKeys();
    expect(useSettingsStore.getState().keys).toEqual(DEFAULT_KEYS);
  });
});

describe("settings", () => {
  it("sanitises anything stored or received", () => {
    const s = sanitizeSettings({ volume: 4, musicVolume: -1, textSize: "huge", quality: "ultra", subtitles: 0, keys: { jump: "Tab" }, totalScore: 9 });
    expect(s.volume).toBe(1);
    expect(s.musicVolume).toBe(0);
    expect(s.textSize).toBe("normal");
    expect(s.quality).toBe("auto");
    expect(s.subtitles).toBe(false);
    expect(s.keys.jump).toBe("Space");
    expect(s).not.toHaveProperty("totalScore");
    expect(Object.keys(sanitizeSettings({})).sort()).toEqual([...SETTING_KEYS].sort());
  });

  it("v1 settings (four fields) keep their values and gain the new ones", () => {
    const migrated = sanitizeSettings({ quality: "low", mouseSensitivity: 2, invertY: true, volume: 0.3 });
    expect(migrated).toMatchObject({ quality: "low", mouseSensitivity: 2, invertY: true, volume: 0.3, subtitles: true, textSize: "normal" });
  });

  it("applySettings replaces local values with the profile's", () => {
    useSettingsStore.getState().applySettings({ textSize: "xlarge", colourSafe: true });
    const s = useSettingsStore.getState();
    expect(s.textSize).toBe("xlarge");
    expect(s.colourSafe).toBe(true);
    expect(pickSettings(s).volume).toBe(DEFAULT_SETTINGS.volume);
  });

  it("bus gains multiply master by channel", () => {
    expect(busGains({ volume: 0.5, musicVolume: 0.5, sfxVolume: 1 })).toEqual({ music: 0.25, sfx: 0.5, ambience: 0.4 });
    expect(busGains({ volume: 0, musicVolume: 1, sfxVolume: 1 }).music).toBe(0);
  });

  it("the <html> classes follow the accessibility settings", () => {
    expect(rootClasses(DEFAULT_SETTINGS)).toEqual([]);
    expect(rootClasses({ textSize: "large", colourSafe: true, reducedMotion: true })).toEqual(["text-large", "colour-safe", "reduce-motion"]);
  });
});

describe("music and audio rules", () => {
  it("every location has a track; loops are 4 bars with pad, bass and arp", () => {
    for (const id of ["street", "home", "mail", "bank", "office", "hospital", "plant", "alert"]) expect(TRACKS[id]).toBeTruthy();
    const ev = loopEvents(TRACKS.street);
    expect(ev.filter((e) => e.voice === "pad")).toHaveLength(12);
    expect(ev.filter((e) => e.voice === "bass")).toHaveLength(8);
    expect(ev.filter((e) => e.voice === "arp")).toHaveLength(32);
    expect(Math.max(...ev.map((e) => e.beat + e.beats))).toBeLessThanOrEqual(16);
    expect(loopEvents(TRACKS.hospital).some((e) => e.voice === "arp")).toBe(false);
    expect(loopSeconds({ bpm: 120 })).toBe(8);
  });

  it("triads are built from the track's scale", () => {
    expect(triad(TRACKS.street, 0)).toEqual([60, 64, 67]); // C major
    expect(triad(TRACKS.bank, 0)).toEqual([57, 60, 64]); // A minor
    expect(triad(TRACKS.street, 5)).toEqual([69, 72, 76]); // vi wraps into the next octave
    expect(midiToHz(69)).toBe(440);
  });

  it("track, ducking and stingers follow the game state", () => {
    expect(musicFor({ location: "bank", finalActive: false })).toBe("bank");
    expect(musicFor({ location: "bank", finalActive: true })).toBe("alert");
    expect(musicFor({ location: null })).toBe("street");
    expect(duckFor({ status: SESSION_STATUS.PAUSED, phase: ENCOUNTER_PHASE.IDLE })).toBe(0.25);
    expect(duckFor({ status: SESSION_STATUS.ENCOUNTER, phase: ENCOUNTER_PHASE.DEFENCE })).toBe(0.4);
    expect(duckFor({ status: SESSION_STATUS.PLAYING, phase: ENCOUNTER_PHASE.IDLE })).toBe(1);
    expect(stingerFor("breach")).toBe("breach");
    expect(stingerFor("other")).toBe(null);
    expect(AMBIENCE.plant).toBe(null); // the plant has its own hum
  });
});

describe("reduced motion and flashing", () => {
  it("nothing flashes faster than 3 Hz", () => {
    expect(safeRate(30)).toBeCloseTo(MAX_FLASH_HZ * 2 * Math.PI);
    expect(safeRate(5)).toBe(5);
    // Count on/off switches over 1 s for a fast blink.
    let switches = 0;
    let last = blinkOn(0, 50, 0, false);
    for (let t = 0.001; t <= 1; t += 0.001) {
      const on = blinkOn(t, 50, 0, false);
      if (on !== last) switches += 1;
      last = on;
    }
    expect(switches / 2).toBeLessThanOrEqual(MAX_FLASH_HZ + 0.5);
  });

  it("calm mode holds lights steady and stops flicker", () => {
    expect(blinkOn(0.3, 9, 0, true)).toBe(true);
    expect(flickerOn(0.3, 14, 0, 0.6, true)).toBe(false);
    expect(pulse01(1.23, 5, 0, true)).toBe(0.5);
    useSettingsStore.getState().setReducedMotion(true);
    expect(blinkOn(10.5, 9)).toBe(true);
  });
});

describe("captions", () => {
  it("show only with subtitles on, and expire", () => {
    vi.useFakeTimers();
    expect(caption("Hello there", { speaker: "Caller" })).toBeTruthy();
    expect(useCaptionStore.getState().captions[0]).toMatchObject({ speaker: "Caller", text: "Hello there", kind: "speech" });
    soundCaption("Phone buzzes");
    expect(useCaptionStore.getState().captions[1].text).toBe("[Phone buzzes]");
    vi.advanceTimersByTime(3000);
    expect(useCaptionStore.getState().captions).toHaveLength(0);
    useSettingsStore.getState().setSubtitles(false);
    expect(caption("Hidden")).toBe(null);
    expect(useCaptionStore.getState().captions).toHaveLength(0);
  });

  it("reading time grows with the text, within limits", () => {
    expect(captionMs("hi")).toBe(2500);
    expect(captionMs("x".repeat(150))).toBe(10000);
    expect(captionMs("x".repeat(1000))).toBe(12000);
  });

  it("counts the modal cards hosting captions, never below zero", () => {
    const s = useCaptionStore.getState;
    expect(s().hosts).toBe(0);
    s().hostOpened();
    s().hostOpened(); // a debrief replacing a decision card can overlap
    s().hostClosed();
    expect(s().hosts).toBe(1);
    s().hostClosed();
    s().hostClosed();
    expect(s().hosts).toBe(0);
  });
});

describe("settings sync", () => {
  it("changedSettings lists only what differs", () => {
    expect(changedSettings({ volume: 1, keys: { a: 1 } }, { volume: 1, keys: { a: 2 }, subtitles: true })).toEqual({ keys: { a: 2 }, subtitles: true });
    expect(changedSettings(null, { volume: 1 })).toEqual({ volume: 1 });
  });

  it("the profile's settings win at sign-in, then changes are saved after a pause", async () => {
    vi.useFakeTimers();
    const save = vi.fn().mockResolvedValue({});
    const stop = startSettingsSync({ fetch: async () => ({ settings: { textSize: "large" } }), save, debounceMs: 500 });
    await vi.waitFor(() => expect(useSettingsStore.getState().textSize).toBe("large"));
    await vi.advanceTimersByTimeAsync(600); // fills in the options the profile lacked
    save.mockClear();
    useSettingsStore.getState().setVolume(0.2);
    useSettingsStore.getState().setVolume(0.3);
    await vi.advanceTimersByTimeAsync(600);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith({ volume: 0.3 });
    stop();
  });

  it("a new profile receives the device's settings; offline keeps local ones", async () => {
    const save = vi.fn().mockResolvedValue({});
    const stop = startSettingsSync({ fetch: async () => ({ settings: null }), save, debounceMs: 10 });
    await vi.waitFor(() => expect(save).toHaveBeenCalled());
    expect(Object.keys(save.mock.calls[0][0]).sort()).toEqual([...SETTING_KEYS].sort());
    stop();

    const save2 = vi.fn();
    const stop2 = startSettingsSync({ fetch: async () => Promise.reject(new Error("down")), save: save2, debounceMs: 10 });
    await new Promise((r) => setTimeout(r, 30));
    useSettingsStore.getState().setVolume(0.1);
    await new Promise((r) => setTimeout(r, 30));
    expect(save2).not.toHaveBeenCalled();
    expect(useSettingsStore.getState().volume).toBe(0.1);
    stop2();
  });
});

describe("loading tips and the study verdict", () => {
  it("tips wrap around and never name a scenario answer", () => {
    expect(LOADING_TIPS.length).toBeGreaterThanOrEqual(12);
    expect(tipAt(LOADING_TIPS.length)).toBe(LOADING_TIPS[0]);
    expect(tipAt(-1)).toBe(LOADING_TIPS.at(-1));
    expect(randomTipIndex(() => 0.999)).toBe(LOADING_TIPS.length - 1);
  });

  it("verdict reads the t-test in plain words", () => {
    expect(verdict(null)).toMatch(/Fewer than two/);
    expect(verdict({ n: 3, t: null, meanDiff: 2 })).toMatch(/same amount/);
    const v = verdict({ n: 6, t: 3.464, df: 5, p: 0.018, cohenDz: 1.414, meanDiff: 2, significant: true });
    expect(v).toMatch(/higher by 2 points/);
    expect(v).toMatch(/t\(5\) = 3.464, p = 0.018/);
    expect(v).toMatch(/statistically significant/);
    expect(verdict({ n: 30, t: 9, df: 29, p: 0.0000001, cohenDz: 1.6, meanDiff: 3, significant: true })).toMatch(/p < 0.001/);
  });
});
