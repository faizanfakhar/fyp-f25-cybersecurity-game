// ============================================================
// howTo.js — remembers which mini-games' how-to-play cards the
// player has seen (localStorage, in-memory where there is none),
// and the card's timing. Pure apart from storage; tested.
// ============================================================

const KEY = "cybercity-howto-seen";
export const HOWTO_SEC = 15; // the card stays up 15 s (or until "Got it")

const memory = new Set();
const storage = () => (typeof localStorage !== "undefined" ? localStorage : null);

function load() {
  try {
    const raw = storage()?.getItem(KEY);
    return new Set(raw ? JSON.parse(raw) : [...memory]);
  } catch {
    return new Set(memory);
  }
}

export const hasSeenHowTo = (gameId) => load().has(gameId);

export function markHowToSeen(gameId) {
  const seen = load();
  seen.add(gameId);
  memory.add(gameId);
  try {
    storage()?.setItem(KEY, JSON.stringify([...seen]));
  } catch {
    // Private mode etc.: the in-memory set still covers this session.
  }
}

/** Countdown label for the card's button. */
export const howToLabel = (secondsLeft) => (secondsLeft > 0 ? `Got it (${Math.ceil(secondsLeft)})` : "Got it");
