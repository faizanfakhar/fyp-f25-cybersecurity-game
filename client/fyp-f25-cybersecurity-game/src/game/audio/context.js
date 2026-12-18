// ============================================================
// audio/context.js — the one AudioContext of the game and its
// three buses (music, sfx, ambience) under the player's volume
// settings. Phaser's sound manager is given the same context
// (engine/config.js), so Phaser pauses it on blur and in the
// background, and resumes it on focus and on the first gesture.
// Everything is synthesised: no audio files to load or license.
// ============================================================

import { useSettingsStore, busGains } from "../store/settingsStore";

let ctx = null;
let buses = null;

/** The shared AudioContext (null without Web Audio, e.g. in tests). */
export const audio = () => {
  if (ctx) return ctx;
  const AC = typeof window !== "undefined" ? window.AudioContext || window.webkitAudioContext : null;
  if (!AC) return null;
  try {
    ctx = new AC();
  } catch {
    ctx = null;
  }
  return ctx;
};

/** Resume a suspended context (it starts suspended until a user gesture). */
export const wake = () => {
  const ac = audio();
  if (ac && ac.state === "suspended") ac.resume().catch(() => {});
  return ac;
};

/** { music, sfx, ambience } gain nodes, created once, following the settings. */
export const getBuses = () => {
  if (buses) return buses;
  const ac = audio();
  if (!ac) return null;
  const make = () => {
    const g = ac.createGain();
    g.connect(ac.destination);
    return g;
  };
  buses = { music: make(), sfx: make(), ambience: make() };
  const apply = (s) => {
    const gains = busGains(s);
    const t = ac.currentTime;
    for (const name of Object.keys(buses)) buses[name].gain.setTargetAtTime(gains[name], t, 0.05);
  };
  apply(useSettingsStore.getState());
  useSettingsStore.subscribe(apply);
  return buses;
};
