// ============================================================
// ransomwareRecovery.js — Ransomware Recovery rules (scenario #11,
// after an infected attachment was opened). Pure, tested.
// Three steps under one timer:
//   1 contain  cut the infected machine off the network
//   2 find     the first machine to encrypt files (patient zero)
//   3 restore  the newest backup taken BEFORE the infection that
//              was kept offline (synced copies are encrypted too)
// Score: 300 per step minus 100 per wrong pick on it (min 0), plus a
// time bonus of up to 100 when all three are done.
// ============================================================

export const LEVELS = Object.freeze({
  1: { name: "Easy", timeSec: 100, machines: 4, backups: 3 },
  2: { name: "Normal", timeSec: 80, machines: 6, backups: 4 },
  3: { name: "Hard", timeSec: 60, machines: 8, backups: 5 },
});

export const STEPS = Object.freeze(["contain", "find", "restore"]);
const STEP_POINTS = 300;
const WRONG_COST = 100;
const TIME_BONUS = 100;

const CONTAIN = [
  { id: "unplug", text: "Unplug its network cable and turn off its Wi-Fi", ok: true, why: "Cutting it off stops the encryption spreading to shared drives." },
  { id: "pay", text: "Pay the ransom to get the key", ok: false, why: "Paying funds criminals and often returns nothing." },
  { id: "restart", text: "Restart the computer", ok: false, why: "A restart can finish the encryption and wipes clues IT needs." },
  { id: "email", text: "Keep working and email IT later", ok: false, why: "Every minute online, more files are encrypted." },
];

const shuffle = (list, rng) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/** Minutes after 09:00 → "HH:MM". */
export const clock = (min) => {
  const h = 9 + Math.floor(min / 60);
  return `${String(h).padStart(2, "0")}:${String(Math.floor(min % 60)).padStart(2, "0")}`;
};

/**
 * @param {number} level
 * @param {() => number} rng
 */
export function createRound(level = 2, rng = Math.random) {
  const L = LEVELS[level] ?? LEVELS[2];
  // Encryption starts on patient zero at about 09:35–09:45.
  const start = 35 + Math.floor(rng() * 10);
  const names = shuffle(["Reception", "Accounts", "Manager", "Sorting", "Front desk", "Stores", "HR", "Dispatch"], rng).slice(0, L.machines);
  const zero = Math.floor(rng() * names.length);
  const spreads = Math.max(1, Math.floor(L.machines / 3));
  const machines = names.map((name, i) => ({ id: `pc-${i + 1}`, name: `${name} PC`, firstLocked: null, files: 0 }));
  machines[zero].firstLocked = clock(start);
  machines[zero].files = 1800 + Math.floor(rng() * 900);
  // Others caught it later, through the shared drive.
  shuffle(machines.filter((_, i) => i !== zero), rng)
    .slice(0, spreads)
    .forEach((m, k) => {
      m.firstLocked = clock(start + 3 + k * 2 + Math.floor(rng() * 2));
      m.files = 80 + Math.floor(rng() * 400);
    });

  // Backups: the right one is the newest offline copy before `start`.
  const good = { id: "b-good", text: `Offline backup drive · ${clock(start - 25)}`, note: "disconnected · verified", ok: true, why: "Kept offline and taken before the infection: clean." };
  const bad = [
    { id: "b-sync", text: `Cloud sync folder · ${clock(start + 6)}`, note: "always connected", ok: false, why: "It synced after the infection: the copies are encrypted too." },
    { id: "b-share", text: `Shared drive snapshot · ${clock(start + 2)}`, note: "online", ok: false, why: "Taken after encryption began, on a drive the malware could reach." },
    { id: "b-old", text: "Offline backup drive · 9 days ago", note: "disconnected", ok: false, why: "Clean, but you would lose nine days of work. A newer clean backup exists." },
    { id: "b-usb", text: `USB stick copy · ${clock(start + 10)}`, note: "was plugged in", ok: false, why: "It was plugged in during the attack, so it was encrypted too." },
  ];
  const backups = shuffle([good, ...bad.slice(0, L.backups - 1)], rng);

  return {
    timeSec: L.timeSec,
    step: 0,
    wrong: [0, 0, 0],
    contain: shuffle(CONTAIN, rng),
    machines,
    zeroId: machines[zero].id,
    backups,
    feedback: null,
  };
}

/** The player picks `id` for the current step. */
export function choose(round, id) {
  const step = STEPS[round.step];
  if (!step) return round;
  let ok;
  let why;
  if (step === "contain") {
    ({ ok, why } = round.contain.find((o) => o.id === id) ?? { ok: false, why: "" });
  } else if (step === "find") {
    ok = id === round.zeroId;
    const m = round.machines.find((x) => x.id === id);
    why = ok
      ? "Right: it encrypted files first. Isolate it and keep it for IT."
      : m?.firstLocked
        ? "It caught the infection later, from the shared drive. Look for the earliest time."
        : "This machine has no locked files.";
  } else {
    ({ ok, why } = round.backups.find((b) => b.id === id) ?? { ok: false, why: "" });
  }
  const wrong = [...round.wrong];
  if (!ok) wrong[round.step] += 1;
  return { ...round, wrong, step: ok ? round.step + 1 : round.step, feedback: { ok, why } };
}

export const isDone = (round) => round.step >= STEPS.length;

/** 0–1000. `timeLeft` counts only when every step is done. */
export function scoreRound(round, timeLeft = 0) {
  const steps = round.wrong.reduce((sum, w, i) => sum + (i < round.step ? Math.max(0, STEP_POINTS - WRONG_COST * w) : 0), 0);
  const bonus = isDone(round) ? Math.round(TIME_BONUS * Math.max(0, Math.min(1, timeLeft / round.timeSec))) : 0;
  return Math.min(1000, steps + bonus);
}
