// ============================================================
// redFlagHunt.js — Red-Flag Hunt rules (scenario #10). Pure, tested.
// The email or web page arrives as segments WITHOUT the answer: the
// player marks the ones they think are warning signs and the server
// scores the marks (hits minus half per false alarm). So the client
// keeps no score; it only tracks marks and the timer.
// ============================================================

export const LEVELS = Object.freeze({
  1: { name: "Easy", timeSec: 90 },
  2: { name: "Normal", timeSec: 60 },
  3: { name: "Hard", timeSec: 40 },
});

/** @param {{ kind, header, segments: { id, text }[] }} hunt */
export function createRound(hunt, level = 2) {
  const L = LEVELS[level] ?? LEVELS[2];
  return {
    kind: hunt?.kind ?? "email",
    header: hunt?.header ?? {},
    segments: (hunt?.segments ?? []).map(({ id, text }) => ({ id, text })),
    marked: [],
    timeSec: L.timeSec,
  };
}

/** Mark or unmark a segment; unknown ids are ignored. */
export function toggleMark(round, id) {
  if (!round.segments.some((g) => g.id === id)) return round;
  const marked = round.marked.includes(id) ? round.marked.filter((m) => m !== id) : [...round.marked, id];
  return { ...round, marked };
}

/** What goes to the server with the result summary. */
export function resultExtra(round) {
  return { picks: [...round.marked] };
}

/**
 * Font size that fits all segments into the play area: start big and
 * shrink until the estimated height fits.
 */
export function fitFontSize(segments, { width = 680, height = 380, max = 16, min = 11, gap = 8 } = {}) {
  for (let size = max; size > min; size -= 1) {
    const charsPerLine = Math.floor(width / (size * 0.55));
    const lineH = size * 1.35;
    const total = segments.reduce((h, g) => h + Math.max(1, Math.ceil(g.text.length / charsPerLine)) * lineH + 12 + gap, 0);
    if (total <= height) return size;
  }
  return min;
}
