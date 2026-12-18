// ============================================================
// audio/music.js — background music per location, generated
// with Web Audio (no files). Each track is a 4-bar loop: a soft
// chord pad, a bass note on beats 1 and 3, and a quiet arpeggio.
//
// loopEvents(track) is pure and unit-tested; MusicPlayer schedules
// the events ahead of time on the music bus and cross-fades when
// the track changes.
// ============================================================

const SCALES = Object.freeze({
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
});

/**
 * root: MIDI note of the key; chords: scale degrees (0-based), one per bar;
 * arp: notes per beat (0 = none); mood words go in the docs.
 */
export const TRACKS = Object.freeze({
  street: { bpm: 96, root: 60, scale: "major", chords: [0, 4, 5, 3], arp: 2, pad: "triangle", mood: "bright, everyday" },
  home: { bpm: 78, root: 65, scale: "major", chords: [0, 2, 3, 4], arp: 1, pad: "sine", mood: "calm, warm" },
  mail: { bpm: 100, root: 67, scale: "mixolydian", chords: [0, 6, 3, 0], arp: 2, pad: "triangle", mood: "busy, light" },
  bank: { bpm: 84, root: 57, scale: "minor", chords: [0, 5, 2, 6], arp: 1, pad: "sine", mood: "serious, steady" },
  office: { bpm: 104, root: 64, scale: "dorian", chords: [0, 3, 0, 4], arp: 2, pad: "triangle", mood: "focused, techy" },
  hospital: { bpm: 70, root: 62, scale: "major", chords: [0, 3, 5, 4], arp: 0, pad: "sine", mood: "quiet, careful" },
  plant: { bpm: 68, root: 48, scale: "minor", chords: [0, 5, 3, 4], arp: 1, pad: "sine", mood: "low, uneasy" },
  alert: { bpm: 128, root: 59, scale: "minor", chords: [0, 0, 5, 6], arp: 4, pad: "sawtooth", mood: "urgent (final attack)" },
});

export const midiToHz = (m) => 440 * 2 ** ((m - 69) / 12);

/** MIDI notes of the triad on a scale degree (wrapping into the next octave). */
export function triad(track, degree) {
  const scale = SCALES[track.scale];
  return [0, 2, 4].map((step) => {
    const i = degree + step;
    return track.root + scale[i % 7] + 12 * Math.floor(i / 7);
  });
}

/**
 * One loop of a track as events in beats: { beat, beats, midi, voice }.
 * voice: "pad" | "bass" | "arp". 4 bars of 4 beats.
 */
export function loopEvents(track) {
  const events = [];
  track.chords.forEach((degree, bar) => {
    const start = bar * 4;
    const notes = triad(track, degree);
    for (const midi of notes) events.push({ beat: start, beats: 4, midi, voice: "pad" });
    events.push({ beat: start, beats: 1.8, midi: notes[0] - 12, voice: "bass" });
    events.push({ beat: start + 2, beats: 1.8, midi: notes[0] - 12, voice: "bass" });
    if (track.arp > 0) {
      const cycle = [notes[0] + 12, notes[1] + 12, notes[2] + 12, notes[1] + 12];
      const step = 1 / track.arp;
      for (let i = 0; i < 4 * track.arp; i += 1) {
        events.push({ beat: start + i * step, beats: step * 0.9, midi: cycle[i % cycle.length], voice: "arp" });
      }
    }
  });
  return events.sort((a, b) => a.beat - b.beat);
}

/** Length of one loop in seconds. */
export const loopSeconds = (track) => (16 * 60) / track.bpm;

const VOICE = {
  pad: { level: 0.05, attack: 0.6, release: 0.8 },
  bass: { level: 0.07, attack: 0.02, release: 0.3, wave: "sine" },
  arp: { level: 0.025, attack: 0.01, release: 0.12, wave: "triangle" },
};

const LOOKAHEAD_S = 0.6;
const TICK_MS = 150;
const FADE_S = 1.6;

/** Plays one track at a time on the given bus, scheduling ahead with a timer. */
export class MusicPlayer {
  constructor(ac, bus) {
    this.ac = ac;
    this.bus = bus;
    this.current = null; // { id, gain, events, loopLen, secPerBeat, startAt, nextIndex, loop, timer }
    this.duck = ac.createGain();
    this.duck.connect(bus);
  }

  play(id) {
    if (this.current?.id === id) return;
    this.stopCurrent();
    const track = TRACKS[id];
    if (!track) return;
    const gain = this.ac.createGain();
    gain.gain.setValueAtTime(0.0001, this.ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(1, this.ac.currentTime + FADE_S);
    gain.connect(this.duck);
    const cur = {
      id,
      track,
      gain,
      events: loopEvents(track),
      secPerBeat: 60 / track.bpm,
      loopLen: loopSeconds(track),
      startAt: this.ac.currentTime + 0.1,
      loop: 0,
      nextIndex: 0,
    };
    cur.timer = setInterval(() => this.schedule(cur), TICK_MS);
    this.current = cur;
    this.schedule(cur);
  }

  /** Lower the music (0..1) under dialogue, the pause menu and so on. */
  setDuck(level) {
    this.duck.gain.setTargetAtTime(Math.max(0.0001, level), this.ac.currentTime, 0.25);
  }

  schedule(cur) {
    if (this.ac.state !== "running") return;
    const horizon = this.ac.currentTime + LOOKAHEAD_S;
    // If the tab slept, skip ahead instead of playing a burst of old notes.
    const loopStart = () => cur.startAt + cur.loop * cur.loopLen;
    while (loopStart() + cur.loopLen < this.ac.currentTime) {
      cur.loop += 1;
      cur.nextIndex = 0;
    }
    for (;;) {
      if (cur.nextIndex >= cur.events.length) {
        cur.loop += 1;
        cur.nextIndex = 0;
      }
      const ev = cur.events[cur.nextIndex];
      const at = loopStart() + ev.beat * cur.secPerBeat;
      if (at > horizon) break;
      if (at >= this.ac.currentTime - 0.05) this.note(cur, ev, at);
      cur.nextIndex += 1;
    }
  }

  note(cur, ev, at) {
    const v = VOICE[ev.voice];
    const len = ev.beats * cur.secPerBeat;
    try {
      const osc = this.ac.createOscillator();
      const g = this.ac.createGain();
      osc.type = v.wave ?? cur.track.pad;
      osc.frequency.value = midiToHz(ev.midi);
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(v.level, at + v.attack);
      g.gain.setValueAtTime(v.level, Math.max(at + v.attack, at + len - v.release));
      g.gain.exponentialRampToValueAtTime(0.0001, at + len);
      osc.connect(g).connect(cur.gain);
      osc.start(at);
      osc.stop(at + len + 0.05);
    } catch {
      /* a dropped note is fine */
    }
  }

  stopCurrent() {
    const cur = this.current;
    if (!cur) return;
    clearInterval(cur.timer);
    const t = this.ac.currentTime;
    cur.gain.gain.cancelScheduledValues(t);
    cur.gain.gain.setValueAtTime(Math.max(0.0001, cur.gain.gain.value), t);
    cur.gain.gain.exponentialRampToValueAtTime(0.0001, t + FADE_S);
    setTimeout(() => cur.gain.disconnect(), (FADE_S + 0.2) * 1000 + 1000);
    this.current = null;
  }

  destroy() {
    this.stopCurrent();
    setTimeout(() => this.duck.disconnect(), (FADE_S + 1.5) * 1000);
  }
}
