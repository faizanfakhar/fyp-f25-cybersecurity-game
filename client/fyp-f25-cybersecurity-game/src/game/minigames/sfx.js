// ============================================================
// sfx.js — tiny synthesised sound effects for the mini-games (no
// audio files to load or credit). Web Audio beeps shaped by a short
// envelope; volume follows the player's setting. Silent where Web
// Audio is missing (tests, old browsers) or before any user gesture.
// ============================================================

import { useSettingsStore } from "../store/settingsStore";

/** name → notes [frequency Hz, start s, length s] and a wave shape. */
export const SOUNDS = Object.freeze({
  click: { wave: "triangle", notes: [[660, 0, 0.05]] },
  good: { wave: "sine", notes: [[660, 0, 0.08], [990, 0.07, 0.1]] },
  bad: { wave: "square", notes: [[220, 0, 0.12], [165, 0.1, 0.16]] },
  tick: { wave: "sine", notes: [[1200, 0, 0.03]] },
  alarm: { wave: "sawtooth", notes: [[440, 0, 0.15], [330, 0.16, 0.15]] },
  win: { wave: "sine", notes: [[523, 0, 0.12], [659, 0.12, 0.12], [784, 0.24, 0.22]] },
  lose: { wave: "triangle", notes: [[392, 0, 0.15], [311, 0.15, 0.15], [247, 0.3, 0.3]] },
});

let ctx = null;
/** The shared AudioContext (null without Web Audio). Also used by systems/ambience.js. */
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

/** Play a named sound. Never throws. */
export function playSfx(name) {
  const sound = SOUNDS[name];
  const volume = useSettingsStore.getState().volume ?? 0.8;
  if (!sound || volume <= 0) return;
  const ac = audio();
  if (!ac) return;
  try {
    if (ac.state === "suspended") ac.resume();
    const now = ac.currentTime;
    for (const [freq, start, len] of sound.notes) {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = sound.wave;
      osc.frequency.value = freq;
      const peak = 0.12 * volume;
      gain.gain.setValueAtTime(0.0001, now + start);
      gain.gain.exponentialRampToValueAtTime(peak, now + start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + start + len);
      osc.connect(gain).connect(ac.destination);
      osc.start(now + start);
      osc.stop(now + start + len + 0.02);
    }
  } catch {
    // Audio is a nicety; a failure must never break the game.
  }
}
