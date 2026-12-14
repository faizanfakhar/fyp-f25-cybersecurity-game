// ============================================================
// passwordForge.js — rules for the Password Forge mini-game (#4).
// Pure and tested. The typed password lives only in the input
// element and in memory for the round; it is never stored, logged
// or sent. Only the score, duration and event types leave.
//
// Crack-time estimate (documented, not zxcvbn):
//   bits = length × log2(character pool), where the pool is the sum
//   of the classes used (a–z 26, A–Z 26, 0–9 10, symbols 33).
//   Penalties: a common password or something from the player's
//   profile → 0 bits (guessed first); each run of 3+ repeated or
//   sequential characters (aaa, 123, abc, qwe) counts as one char;
//   a year 1950–2029 counts as one char.
//   Guesses needed ≈ 2^bits / 2, at 10 billion guesses a second
//   (an offline attack on a leaked, fast hash).
// ============================================================

export const GUESSES_PER_SEC = 1e10;

export const LEVELS = Object.freeze({
  1: { name: "Easy", timeSec: 120, minYears: 1, accounts: 2 },
  2: { name: "Normal", timeSec: 90, minYears: 100, accounts: 2 },
  3: { name: "Hard", timeSec: 60, minYears: 10000, accounts: 3 },
});

/** The made-up player profile shown on screen: using any of it is weak. */
export const PROFILE = Object.freeze({ name: "Ayesha", pet: "Mano", year: "1999", city: "Lahore" });

const COMMON = new Set([
  "password", "password1", "password123", "123456", "12345678", "123456789", "1234567890", "qwerty",
  "qwerty123", "abc123", "111111", "000000", "iloveyou", "admin", "welcome", "letmein", "monkey",
  "dragon", "football", "cricket", "pakistan", "pakistan123", "lahore", "karachi", "islamabad",
  "sunshine", "princess", "baseball", "superman", "trustno1", "passw0rd", "p@ssw0rd", "p@ssword",
  "admin123", "login", "starwars", "master", "hello", "hello123", "freedom", "whatever", "zaq12wsx",
  "1q2w3e4r", "asdfgh", "asdfghjkl", "qazwsx", "pass1234", "mypassword", "secret", "cybercity",
]);

const KEYBOARD = ["qwertyuiop", "asdfghjkl", "zxcvbnm", "1234567890"];

/** Classes present in the password. */
function pool(pw) {
  let size = 0;
  if (/[a-z]/.test(pw)) size += 26;
  if (/[A-Z]/.test(pw)) size += 26;
  if (/[0-9]/.test(pw)) size += 10;
  if (/[^a-zA-Z0-9]/.test(pw)) size += 33;
  return size;
}

const leetFold = (s) => s.toLowerCase().replace(/[@4]/g, "a").replace(/3/g, "e").replace(/[1!|]/g, "i").replace(/0/g, "o").replace(/[$5]/g, "s");

/** Effective length after collapsing runs, sequences and years. */
function effectiveLength(pw) {
  let s = pw.replace(/(19[5-9]\d|20[0-2]\d)/g, "Y");
  // Repeats: aaa → a
  s = s.replace(/(.)\1{2,}/g, "$1");
  // Sequences of 3+ (abc, 321, qwe) → one char.
  const lower = s.toLowerCase();
  let out = 0;
  let i = 0;
  while (i < lower.length) {
    let j = i + 1;
    const step = lower.charCodeAt(j) - lower.charCodeAt(i);
    if (Math.abs(step) === 1) {
      while (j + 1 < lower.length && lower.charCodeAt(j + 1) - lower.charCodeAt(j) === step) j += 1;
    }
    let run = j - i + (Math.abs(step) === 1 ? 1 : 0);
    // Keyboard rows.
    if (run < 3) {
      for (const row of KEYBOARD) {
        let k = 0;
        while (i + k < lower.length && row.includes(lower.slice(i, i + k + 1))) k += 1;
        if (k >= 3) run = Math.max(run, k);
      }
    }
    if (run >= 3) {
      out += 1;
      i += run;
    } else {
      out += 1;
      i += 1;
    }
  }
  return out;
}

/** Why a password is guessed straight away, or null. */
export function weakness(pw, { avoid = [] } = {}) {
  if (!pw) return "empty";
  const folded = leetFold(pw);
  if (COMMON.has(pw.toLowerCase()) || COMMON.has(folded)) return "common";
  const profile = [PROFILE.name, PROFILE.pet, PROFILE.city, ...avoid].map((w) => w.toLowerCase());
  const bare = folded.replace(/[^a-z]/g, "");
  if (bare.length > 0 && profile.some((w) => w.length >= 3 && bare === w)) return "profile";
  if (profile.some((w) => w.length >= 3 && folded.includes(w)) && pw.length < 16) return "profile";
  if (folded.includes(PROFILE.year) && pw.length < 16) return "profile";
  return null;
}

/** Estimated entropy in bits. */
export function estimateBits(pw, opts = {}) {
  if (weakness(pw, opts)) return 0;
  const size = pool(pw);
  if (!size) return 0;
  return effectiveLength(pw) * Math.log2(size);
}

/** Seconds to crack, on average. */
export function crackSeconds(pw, opts = {}) {
  const bits = estimateBits(pw, opts);
  if (bits === 0) return 0;
  return 2 ** bits / 2 / GUESSES_PER_SEC;
}

const YEAR = 365.25 * 24 * 3600;

/** "instantly", "5 minutes", "3 years", "centuries" … */
export function formatDuration(seconds) {
  if (seconds < 1) return "instantly";
  const units = [
    [YEAR * 1000, "centuries", true],
    [YEAR, "year"],
    [30 * 24 * 3600, "month"],
    [24 * 3600, "day"],
    [3600, "hour"],
    [60, "minute"],
    [1, "second"],
  ];
  if (seconds >= YEAR * 100000) return "millions of years";
  if (seconds >= YEAR * 1000) return `${Math.round(seconds / YEAR).toLocaleString("en-US")} years`;
  for (const [size, name] of units) {
    if (seconds >= size) {
      const n = Math.floor(seconds / size);
      return `${n} ${name}${n === 1 ? "" : "s"}`;
    }
  }
  return "instantly";
}

/** 0–4 strength band for the meter colour. */
export function band(seconds, minYears) {
  if (seconds < 3600) return 0;
  if (seconds < 30 * 24 * 3600) return 1;
  if (seconds < minYears * YEAR) return 2;
  if (seconds < minYears * YEAR * 1000) return 3;
  return 4;
}

/**
 * Try to forge an account's password.
 * @param {string} pw  the typed password (not kept beyond the round)
 * @param {string[]} used  passwords already forged this round
 * @returns {{ ok: boolean, reason: null|"common"|"profile"|"reused"|"weak"|"empty" }}
 */
export function tryForge(pw, used, level) {
  const L = LEVELS[level] ?? LEVELS[2];
  const w = weakness(pw);
  if (w) return { ok: false, reason: w };
  if (used.includes(pw)) return { ok: false, reason: "reused" };
  if (crackSeconds(pw) < L.minYears * YEAR) return { ok: false, reason: "weak" };
  return { ok: true, reason: null };
}

/**
 * Final score (0–1000, server pass mark 600).
 *   win  (every account forged in time): 600 + up to 250 for time left
 *        + up to 150 for few rejected attempts (−30 each)
 *   lose: at most 500, by accounts forged
 */
export function scoreRound({ forged, accounts, rejects, timeLeftSec, timeSec }) {
  if (forged < accounts || timeLeftSec <= 0) return Math.round((500 * forged) / accounts);
  const speed = Math.min(1, Math.max(0, timeLeftSec / timeSec));
  return Math.round(600 + 250 * speed + Math.max(0, 150 - 30 * rejects));
}
