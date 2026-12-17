// ============================================================
// resultTiming.js — the duration a mini-game reports. The server
// rejects a result whose events are later than its duration, and the
// final "win" / "lose" event is logged a moment after the clock is
// read, so the duration always covers the last event.
// ============================================================

/** @param {number} durationMs @param {{ t: number }[]} trail @param {number} minMs */
export function reportedDuration(durationMs, trail, minMs = 0) {
  const lastEvent = trail.length ? trail[trail.length - 1].t : 0;
  return Math.max(minMs, Math.round(durationMs), lastEvent);
}
