// ============================================================
// audio/AudioDirector.js — what plays when, driven by the stores:
//
//   location          music track + ambience bed
//   attack goes live  warning sting                [Tense sting]
//   phone message     notification blip            [Phone buzzes]
//   verdict           blocked / contained / breach stinger
//   final attack      "alert" track and a siren    [Alarm sounding]
//   pause / defence   music ducked so text and thinking come first
//   any UI button     a soft click
//
// Sound cues are captioned when Subtitles are on. The Power Plant
// hum is started by its interior (systems/ambience.js). Started
// by PlayPage, stopped when leaving /play.
// ============================================================

import { audio, getBuses, wake } from "./context";
import { MusicPlayer } from "./music";
import { playSfx } from "../minigames/sfx";
import { soundCaption } from "../store/captionStore";
import { usePlayerStore } from "../store/playerStore";
import { useEncounterStore, ENCOUNTER_PHASE } from "../store/encounterStore";
import { useSessionStore, SESSION_STATUS } from "../store/sessionStore";
import { usePhoneStore } from "../store/phoneStore";

/** Ambience bed per location: filtered noise level and cutoff; beeps for the ward monitors. */
export const AMBIENCE = Object.freeze({
  street: { noise: 0.05, cutoff: 380 }, // distant traffic
  home: { noise: 0.008, cutoff: 600 },
  mail: { noise: 0.018, cutoff: 900 },
  bank: { noise: 0.014, cutoff: 800 },
  office: { noise: 0.02, cutoff: 1200 }, // air-con and servers
  hospital: { noise: 0.012, cutoff: 900, beep: { hz: 1046, everyS: 1.6, level: 0.02 } },
  plant: null, // its own hum
});

/** Which track to play. */
export const musicFor = ({ location, finalActive }) => (finalActive ? "alert" : location || "street");

/** How loud the music is under the current state (1 = full). */
export const duckFor = ({ status, phase }) => {
  if (status === SESSION_STATUS.PAUSED) return 0.25;
  if (phase === ENCOUNTER_PHASE.DEFENCE || phase === ENCOUNTER_PHASE.SENDING) return 0.4;
  return 1;
};

/** The stinger for a server verdict. */
export const stingerFor = (outcome) => ({ blocked: "blocked", contained: "contained", breach: "breach" })[outcome] ?? null;

let noiseBuffer = null;
const brownNoise = (ac) => {
  if (noiseBuffer) return noiseBuffer;
  const length = ac.sampleRate * 2;
  noiseBuffer = ac.createBuffer(1, length, ac.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i += 1) {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    data[i] = last * 3.5;
  }
  return noiseBuffer;
};

function startAmbience(ac, bus, spec) {
  if (!spec) return () => {};
  const out = ac.createGain();
  out.gain.setValueAtTime(0.0001, ac.currentTime);
  out.gain.exponentialRampToValueAtTime(spec.noise, ac.currentTime + 1.5);
  out.connect(bus);
  const src = ac.createBufferSource();
  src.buffer = brownNoise(ac);
  src.loop = true;
  const filter = ac.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = spec.cutoff;
  src.connect(filter).connect(out);
  src.start();
  let beepTimer = null;
  if (spec.beep) {
    beepTimer = setInterval(() => {
      if (ac.state !== "running") return;
      const t = ac.currentTime;
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.frequency.value = spec.beep.hz;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(spec.beep.level, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      osc.connect(g).connect(bus);
      osc.start(t);
      osc.stop(t + 0.15);
    }, spec.beep.everyS * 1000);
  }
  return () => {
    clearInterval(beepTimer);
    const t = ac.currentTime;
    out.gain.cancelScheduledValues(t);
    out.gain.setValueAtTime(Math.max(0.0001, out.gain.value), t);
    out.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
    setTimeout(() => {
      try {
        src.stop();
      } catch {
        /* stopped */
      }
      out.disconnect();
    }, 1500);
  };
}

/** Start the director. Returns stop(). Silent (and harmless) without Web Audio. */
export function startAudioDirector() {
  const ac = audio();
  const buses = getBuses();
  if (!ac || !buses) return () => {};

  const music = new MusicPlayer(ac, buses.music);
  let stopAmbience = () => {};
  let ambienceFor = undefined;
  let sirenTimer = null;
  const unsubs = [];

  const finalActive = () => Boolean(useEncounterStore.getState().final);

  const refreshMusic = () => {
    const location = usePlayerStore.getState().location;
    music.play(musicFor({ location, finalActive: finalActive() }));
    if (location !== ambienceFor) {
      stopAmbience();
      ambienceFor = location;
      stopAmbience = startAmbience(ac, buses.ambience, AMBIENCE[location]);
    }
  };
  const refreshDuck = () => {
    music.setDuck(duckFor({ status: useSessionStore.getState().status, phase: useEncounterStore.getState().phase }));
  };

  const setSiren = (on) => {
    if (on && !sirenTimer) {
      playSfx("siren");
      soundCaption("Alarm sounding", 3500);
      sirenTimer = setInterval(() => playSfx("siren"), 2400);
    } else if (!on && sirenTimer) {
      clearInterval(sirenTimer);
      sirenTimer = null;
    }
  };

  // Music waits for the first click (browsers keep audio suspended until then).
  const onGesture = () => wake();
  window.addEventListener("pointerdown", onGesture, true);
  window.addEventListener("keydown", onGesture, true);
  // A soft click for every UI button (mouse, touch or keyboard activation).
  const onClick = (e) => {
    if (e.target instanceof Element && e.target.closest("button, [role='button'], a")) playSfx("ui");
  };
  document.addEventListener("click", onClick, true);

  unsubs.push(
    usePlayerStore.subscribe((s, prev) => {
      if (s.location !== prev.location) refreshMusic();
    }),
    useSessionStore.subscribe((s, prev) => {
      if (s.status !== prev.status) refreshDuck();
    }),
    useEncounterStore.subscribe((s, prev) => {
      if (s.phase !== prev.phase) refreshDuck();
      if (s.live && !prev.live) {
        playSfx("sting");
        soundCaption("Tense sting: something is happening");
      }
      if (s.result && s.result !== prev.result) {
        const sting = stingerFor(s.result.outcome);
        if (sting) {
          playSfx(sting);
          soundCaption({ blocked: "Success chime", contained: "Relieved chord", breach: "Low warning tones" }[s.result.outcome]);
        }
      }
      if (Boolean(s.final) !== Boolean(prev.final)) {
        setSiren(Boolean(s.final));
        refreshMusic();
      }
    }),
    usePhoneStore.subscribe((s, prev) => {
      const fresh = s.notifications.length > prev.notifications.length && !s.notifications[0]?.read;
      if (fresh) {
        playSfx("notify");
        soundCaption("Phone buzzes: new message");
      }
    }),
  );

  refreshMusic();
  refreshDuck();

  return () => {
    unsubs.forEach((u) => u());
    window.removeEventListener("pointerdown", onGesture, true);
    window.removeEventListener("keydown", onGesture, true);
    document.removeEventListener("click", onClick, true);
    setSiren(false);
    stopAmbience();
    music.destroy();
  };
}
