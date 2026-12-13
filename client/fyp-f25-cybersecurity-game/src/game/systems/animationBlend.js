// ============================================================
// animationBlend.js — idle / walk / run weights from speed.
// Pure maths, unit tested. The player controller feeds these to
// three.js AnimationActions when a rigged model is loaded.
//
//   speed:  0 ──── walk ──── run
//   idle:   1        0        0
//   walk:   0        1        0
//   run:    0        0        1
// with linear cross-fades between the anchors. Weights sum to 1.
// ============================================================

/**
 * @param {number} speed horizontal speed, m/s
 * @param {{ walk: number, run: number }} anchors speeds where walk / run are fully on
 */
export function locomotionWeights(speed, { walk, run }) {
  const s = Math.max(0, speed);
  if (s >= run) return { idle: 0, walk: 0, run: 1 };
  if (s >= walk) {
    const t = (s - walk) / (run - walk);
    return { idle: 0, walk: 1 - t, run: t };
  }
  const t = s / walk;
  return { idle: 1 - t, walk: t, run: 0 };
}

/**
 * Playback rate so feet do not slide: a clip authored at `clipSpeed`
 * m/s plays faster or slower to match the actual speed.
 */
export function playbackRate(speed, clipSpeed, min = 0.6, max = 1.6) {
  if (clipSpeed <= 0 || speed <= 0) return 1;
  return Math.min(max, Math.max(min, speed / clipSpeed));
}
