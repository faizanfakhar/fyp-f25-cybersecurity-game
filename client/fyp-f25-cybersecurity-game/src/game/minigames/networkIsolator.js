// ============================================================
// networkIsolator.js — Network Isolator rules (scenario #22). Pure, tested.
// A strategy puzzle on the hospital network. Ransomware starts on one
// PC. Each turn the player cuts up to N links, then the infection
// spreads one hop along every link still standing. It ends when the
// infection can't reach anything new. Save the critical systems
// (patient monitors, pharmacy, records) first; every other machine
// saved adds a little.
//
// Score: all three critical systems safe is a win: 600 + 400 × the
// share of other machines saved. Losing any critical system scores
// below the pass mark (600): 450 × critical share + 140 × others share.
// ============================================================

export const LEVELS = Object.freeze({
  1: { name: "Easy", cuts: 3, turnSec: 15, headStart: 0, detail: "3 cuts a turn · 15 s turns" },
  2: { name: "Normal", cuts: 2, turnSec: 10, headStart: 0, detail: "2 cuts a turn · 10 s turns" },
  3: { name: "Hard", cuts: 2, turnSec: 7, headStart: 1, detail: "2 cuts a turn · 7 s turns · it has already spread" },
});

/** The hospital network (design space 760×560; the map sits below the header). */
export const NODES = Object.freeze([
  { id: "reception", label: "Reception PC", x: 90, y: 150, kind: "pc" },
  { id: "lab", label: "Lab PC", x: 90, y: 290, kind: "pc" },
  { id: "admin", label: "Admin office PC", x: 90, y: 430, kind: "pc" },
  { id: "guest", label: "Guest Wi-Fi", x: 250, y: 100, kind: "net" },
  { id: "front", label: "Front switch", x: 250, y: 220, kind: "switch" },
  { id: "back", label: "Back-office switch", x: 250, y: 370, kind: "switch" },
  { id: "core", label: "Core switch", x: 410, y: 290, kind: "switch" },
  { id: "ward", label: "Ward switch", x: 540, y: 160, kind: "switch" },
  { id: "server", label: "Server switch", x: 540, y: 410, kind: "switch" },
  { id: "nurse", label: "Nurse station", x: 690, y: 95, kind: "pc" },
  { id: "monitors", label: "Patient monitors", x: 690, y: 200, kind: "critical" },
  { id: "pharmacy", label: "Pharmacy system", x: 690, y: 300, kind: "critical" },
  { id: "records", label: "Records server", x: 690, y: 400, kind: "critical" },
  { id: "backup", label: "Backup server", x: 540, y: 475, kind: "pc" },
]);

/** Links, as "a-b". The guest Wi-Fi reaching the ward switch is the flat-network flaw. */
export const LINKS = Object.freeze([
  ["reception", "guest"], ["reception", "front"], ["reception", "lab"], ["lab", "front"], ["lab", "back"],
  ["admin", "back"], ["admin", "lab"], ["admin", "guest"], ["guest", "ward"], ["front", "core"],
  ["back", "core"], ["core", "ward"], ["core", "server"], ["back", "backup"],
  ["ward", "nurse"], ["ward", "monitors"], ["ward", "pharmacy"], ["server", "pharmacy"],
  ["server", "records"], ["backup", "server"], ["nurse", "monitors"],
].map(([a, b]) => ({ id: `${a}-${b}`, a, b })));

export const CRITICAL = NODES.filter((n) => n.kind === "critical").map((n) => n.id);
const START_IDS = ["reception", "lab", "admin"];

export function createRound(level = 2, { start = "reception" } = {}) {
  const L = LEVELS[level] ?? LEVELS[2];
  const first = START_IDS.includes(start) ? start : "reception";
  let round = {
    level,
    cutsPerTurn: L.cuts,
    turnSec: L.turnSec,
    timeSec: 120,
    infected: [first],
    cut: [],
    cutsLeft: L.cuts,
    turn: 1,
    over: false,
  };
  // Hard: the screens were already locking before you got there.
  for (let i = 0; i < L.headStart; i += 1) round = { ...spread(round), turn: 1 };
  return round;
}

const linkById = Object.fromEntries(LINKS.map((l) => [l.id, l]));

/** Links still standing that touch an infected node and a clean one. */
export function frontier(round) {
  const inf = new Set(round.infected);
  return LINKS.filter((l) => !round.cut.includes(l.id) && inf.has(l.a) !== inf.has(l.b)).map((l) => l.id);
}

/** Cut a link this turn (if any cuts are left and it isn't cut already). */
export function cutLink(round, linkId) {
  if (round.over || round.cutsLeft <= 0 || !linkById[linkId] || round.cut.includes(linkId)) return round;
  const next = { ...round, cut: [...round.cut, linkId], cutsLeft: round.cutsLeft - 1 };
  return frontier(next).length === 0 ? { ...next, over: true } : next;
}

/** End the turn: the infection spreads one hop, then new cuts. */
export function spread(round) {
  if (round.over) return round;
  const inf = new Set(round.infected);
  const reached = new Set();
  for (const id of frontier(round)) {
    const l = linkById[id];
    reached.add(inf.has(l.a) ? l.b : l.a);
  }
  const infected = [...round.infected, ...[...reached].filter((n) => !inf.has(n))];
  const next = { ...round, infected, turn: round.turn + 1, cutsLeft: round.cutsPerTurn };
  return frontier(next).length === 0 ? { ...next, over: true } : next;
}

/** Spread until nothing new can be reached (time ran out). */
export function runOut(round) {
  let r = { ...round, cutsLeft: 0 };
  for (let guard = 0; !r.over && guard < NODES.length; guard += 1) r = { ...spread(r), cutsLeft: 0 };
  return { ...r, over: true };
}

export function savedCounts(round) {
  const inf = new Set(round.infected);
  const critical = CRITICAL.filter((id) => !inf.has(id)).length;
  const others = NODES.filter((n) => n.kind !== "critical");
  return { critical, criticalTotal: CRITICAL.length, others: others.filter((n) => !inf.has(n.id)).length, othersTotal: others.length };
}

export function scoreRound(round) {
  const s = savedCounts(round);
  const others = s.others / s.othersTotal;
  if (s.critical === s.criticalTotal) return Math.round(600 + 400 * others);
  return Math.round((450 * s.critical) / s.criticalTotal + 140 * others);
}

export const isWin = (round) => savedCounts(round).critical === CRITICAL.length;
