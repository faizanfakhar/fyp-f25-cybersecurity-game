// ============================================================
// patchRush.js — Patch Rush rules (scenario #23). Pure, tested.
// Flaws on the ward's devices and a pile of fixes (some are traps)
// arrive WITHOUT the answer. The player drags a fix onto each flaw
// before the shift starts; the server scores the pairs (right minus
// half per wrong), so the client keeps no score.
// Each fix card can sit on one flaw at a time: dropping it on a new
// flaw moves it; dropping on a taken flaw sends the old card back.
// On Hard a placement is final.
// ============================================================

import { seededRng, shuffle } from "./rng";

export const LEVELS = Object.freeze({
  1: { name: "Easy", timeSec: 120, locked: false, detail: "120 seconds · move cards freely" },
  2: { name: "Normal", timeSec: 80, locked: false, detail: "80 seconds · move cards freely" },
  3: { name: "Hard", timeSec: 50, locked: true, detail: "50 seconds · every drop is final" },
});

/** @param {{ flaws: {id, device, text}[], fixes: {id, text}[] }} match  (no answers) */
export function createRound(match, level = 2, seed = Date.now()) {
  const L = LEVELS[level] ?? LEVELS[2];
  const rng = seededRng(seed);
  return {
    flaws: (match?.flaws ?? []).map(({ id, device, text }) => ({ id, device, text })),
    fixes: shuffle((match?.fixes ?? []).map(({ id, text }) => ({ id, text })), rng),
    placed: {}, // flawId → fixId
    locked: L.locked,
    timeSec: L.timeSec,
  };
}

/** The flaw a fix currently sits on, if any. */
export const flawOf = (round, fixId) => Object.keys(round.placed).find((f) => round.placed[f] === fixId) ?? null;

/** Drop a fix on a flaw. Unknown ids, and any change on Hard, are ignored. */
export function place(round, flawId, fixId) {
  if (!round.flaws.some((f) => f.id === flawId) || !round.fixes.some((x) => x.id === fixId)) return round;
  if (round.locked && (round.placed[flawId] || flawOf(round, fixId))) return round;
  const placed = { ...round.placed };
  const from = flawOf(round, fixId);
  if (from) delete placed[from];
  placed[flawId] = fixId; // a card already there goes back to the pile
  return { ...round, placed };
}

/** Take a fix back off its flaw (not on Hard). */
export function unplace(round, flawId) {
  if (round.locked || !round.placed[flawId]) return round;
  const placed = { ...round.placed };
  delete placed[flawId];
  return { ...round, placed };
}

export const allPlaced = (round) => round.flaws.every((f) => round.placed[f.id]);

/** What goes to the server with the result summary. */
export function resultExtra(round) {
  return { pairs: Object.entries(round.placed).map(([flaw, fix]) => ({ flaw, fix })) };
}
