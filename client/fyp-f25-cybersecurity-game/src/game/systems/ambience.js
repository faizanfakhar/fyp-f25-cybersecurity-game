// ============================================================
// ambience.js — background loops synthesised with Web Audio (no
// audio files): the Power Plant's low machine hum. Volume follows
// the player's setting; silent without Web Audio. start() returns
// a stop function. Pure maths (humGain) is tested.
// ============================================================

import { audio } from "../minigames/sfx";
import { useSettingsStore } from "../store/settingsStore";

/** Hum loudness for a volume setting: quiet, so it never covers speech. */
export const humGain = (volume) => Math.max(0, Math.min(1, Number(volume) || 0)) * 0.05;

/** Start the plant hum (two low tones with a slow wobble). Never throws. */
export function startHum() {
  const ac = audio();
  if (!ac) return () => {};
  try {
    const master = ac.createGain();
    master.gain.value = humGain(useSettingsStore.getState().volume ?? 0.8);
    master.connect(ac.destination);
    const tones = [[55, "sine", 1], [110, "triangle", 0.4], [165, "sine", 0.15]].map(([freq, type, level]) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      g.gain.value = level;
      osc.connect(g).connect(master);
      osc.start();
      return osc;
    });
    // A slow wobble so it sounds like machinery, not a test tone.
    const lfo = ac.createOscillator();
    const depth = ac.createGain();
    lfo.frequency.value = 0.35;
    depth.gain.value = master.gain.value * 0.3;
    lfo.connect(depth).connect(master.gain);
    lfo.start();
    const unsubscribe = useSettingsStore.subscribe((s) => {
      master.gain.value = humGain(s.volume);
    });
    return () => {
      unsubscribe();
      for (const o of [...tones, lfo]) {
        try {
          o.stop();
        } catch {
          /* already stopped */
        }
      }
      master.disconnect();
    };
  } catch {
    return () => {};
  }
}
