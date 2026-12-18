// ============================================================
// sfx.js — tiny synthesised sound effects for the mini-games (no
// audio files to load or credit). Web Audio beeps shaped by a short
// envelope, on the sfx bus (audio/context.js), which follows the
// player's master and effects volume. Silent where Web
// Audio is missing (tests, old browsers) or before any user gesture.
// ============================================================

import { audio, getBuses, wake } from "../audio/context";

/** name → notes [frequency Hz, start s, length s] and a wave shape. */
export const SOUNDS = Object.freeze({
  click: { wave: "triangle", notes: [[660, 0, 0.05]] },
  good: { wave: "sine", notes: [[660, 0, 0.08], [990, 0.07, 0.1]] },
  bad: { wave: "square", notes: [[220, 0, 0.12], [165, 0.1, 0.16]] },
  tick: { wave: "sine", notes: [[1200, 0, 0.03]] },
  alarm: { wave: "sawtooth", notes: [[440, 0, 0.15], [330, 0.16, 0.15]] },
  win: { wave: "sine", notes: [[523, 0, 0.12], [659, 0.12, 0.12], [784, 0.24, 0.22]] },
  lose: { wave: "triangle", notes: [[392, 0, 0.15], [311, 0.15, 0.15], [247, 0.3, 0.3]] },
  // Phase 10: UI, phone and story cues (audio/AudioDirector.js).
  ui: { wave: "sine", level: 0.45, notes: [[880, 0, 0.035]] },
  notify: { wave: "sine", level: 0.8, notes: [[740, 0, 0.09], [988, 0.12, 0.12]] },
  sting: { wave: "sawtooth", level: 0.55, notes: [[233, 0, 0.5], [247, 0.04, 0.5], [349, 0.3, 0.6]] },
  blocked: { wave: "sine", notes: [[523, 0, 0.14], [659, 0.12, 0.14], [784, 0.24, 0.14], [1047, 0.36, 0.3]] },
  contained: { wave: "triangle", notes: [[440, 0, 0.16], [554, 0.16, 0.24]] },
  breach: { wave: "sawtooth", level: 0.7, notes: [[196, 0, 0.3], [185, 0.25, 0.3], [147, 0.5, 0.6]] },
  siren: { wave: "square", level: 0.5, notes: [[660, 0, 0.35], [520, 0.4, 0.35]] },
});

// The shared context lives in audio/context.js; re-exported for old imports.
export { audio };

/** Play a named sound. Never throws. */
export function playSfx(name) {
  const sound = SOUNDS[name];
  if (!sound) return;
  const ac = wake();
  const bus = getBuses()?.sfx;
  if (!ac || !bus) return;
  try {
    const now = ac.currentTime;
    for (const [freq, start, len] of sound.notes) {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = sound.wave;
      osc.frequency.value = freq;
      const peak = 0.12 * (sound.level ?? 1);
      gain.gain.setValueAtTime(0.0001, now + start);
      gain.gain.exponentialRampToValueAtTime(peak, now + start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + start + len);
      osc.connect(gain).connect(bus);
      osc.start(now + start);
      osc.stop(now + start + len + 0.02);
    }
  } catch {
    // Audio is a nicety; a failure must never break the game.
  }
}
