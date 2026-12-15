// ============================================================
// segmentPlant.js — Segment the Plant rules (scenario #26). Pure, tested.
//
// A plant network map: office (IT) machines on the left, control
// systems (OT) on the right, and the links between them. The player:
//   - places firewalls on links (a firewall stops all traffic on it),
//   - moves shared servers into the DMZ (reachable from both sides,
//     but traffic never passes *through* a DMZ server),
// then runs the attack: from the attacker's foothold, can it reach a
// control system? The plant must still work: every business flow
// (reports, data collection, engineering) has to stay connected, so
// firewalling everything is not an answer.
//
// Generic and non-operational: no real products or protocols.
// ============================================================

export const LEVELS = Object.freeze({
  1: { name: "Easy", firewalls: 2, dmz: 1, timeSec: 150, extras: [] },
  2: { name: "Normal", firewalls: 3, dmz: 2, timeSec: 120, extras: ["vendor", "laptop"] },
  3: { name: "Hard", firewalls: 3, dmz: 2, timeSec: 90, extras: ["vendor", "laptop", "pump", "test-cable"] },
});

export const WIN_SCORE = 600;

// x / y in the 760 × 560 design space (map area y 90–470).
const NODES = [
  { id: "internet", label: "Internet", zone: "outside", x: 45, y: 300, icon: "🌐" },
  { id: "mail", label: "Mail server", zone: "it", x: 140, y: 140, icon: "✉️" },
  { id: "office", label: "Office PCs", zone: "it", x: 135, y: 300, icon: "🖥️" },
  { id: "files", label: "File server", zone: "it", x: 150, y: 405, icon: "🗄️" },
  // Shared servers start on the office side; in the DMZ they sit at dmzX.
  { id: "historian", label: "Data historian", zone: "it", x: 240, y: 240, dmzX: 380, icon: "📈", dmzable: true },
  { id: "vendor", label: "Vendor remote access", zone: "outside", x: 240, y: 110, dmzX: 380, icon: "🛠️", dmzable: true, extra: "vendor" },
  { id: "laptop", label: "Engineer's laptop", zone: "ot", x: 530, y: 345, icon: "💻", extra: "laptop" },
  { id: "ews", label: "Engineering workstation", zone: "ot", x: 600, y: 405, icon: "🧰" },
  { id: "hmi", label: "Control room HMI", zone: "ot", x: 585, y: 215, icon: "📟" },
  { id: "controller", label: "Turbine controller", zone: "ot", x: 695, y: 300, icon: "⚙️" },
  { id: "pump", label: "Cooling pump controller", zone: "ot", x: 695, y: 130, icon: "💧", extra: "pump" },
];

const LINKS = [
  { id: "internet-mail", a: "internet", b: "mail" },
  { id: "mail-office", a: "mail", b: "office" },
  { id: "office-files", a: "office", b: "files" },
  { id: "office-historian", a: "office", b: "historian" },
  { id: "historian-hmi", a: "historian", b: "hmi" },
  { id: "files-ews", a: "files", b: "ews" }, // an old shared folder the engineers still map
  { id: "hmi-controller", a: "hmi", b: "controller" },
  { id: "ews-controller", a: "ews", b: "controller" },
  { id: "ews-hmi", a: "ews", b: "hmi" },
  { id: "internet-vendor", a: "internet", b: "vendor", extra: "vendor" },
  { id: "vendor-controller", a: "vendor", b: "controller", extra: "vendor" },
  { id: "office-laptop", a: "office", b: "laptop", extra: "laptop" }, // office Wi-Fi
  { id: "laptop-controller", a: "laptop", b: "controller", extra: "laptop" },
  { id: "controller-pump", a: "controller", b: "pump", extra: "pump" },
  { id: "hmi-pump", a: "hmi", b: "pump", extra: "pump" },
  { id: "office-controller", a: "office", b: "controller", extra: "test-cable", label: "old test cable" },
];

// What the plant needs to keep working.
const FLOWS = [
  { a: "internet", b: "mail", label: "Email reaches the office" },
  { a: "office", b: "files", label: "Staff open shared files" },
  { a: "office", b: "historian", label: "Managers read plant reports" },
  { a: "historian", b: "hmi", label: "The historian collects readings" },
  { a: "hmi", b: "controller", label: "Operators control the turbine" },
  { a: "ews", b: "controller", label: "Engineers update the controller" },
  { a: "vendor", b: "controller", label: "The vendor can support the turbine", extra: "vendor" },
  { a: "laptop", b: "controller", label: "The engineer's laptop reaches the controller", extra: "laptop" },
  { a: "hmi", b: "pump", label: "Operators control the cooling pump", extra: "pump" },
];

const inLevel = (extras) => (item) => !item.extra || extras.includes(item.extra);

/** The map for a level: nodes, links and the flows that must survive. */
export function levelMap(level) {
  const L = LEVELS[level] ?? LEVELS[2];
  const keep = inLevel(L.extras);
  return { nodes: NODES.filter(keep), links: LINKS.filter(keep), flows: FLOWS.filter(keep) };
}

export const STARTS = ["office", "files", "mail"];

export function createRound(level, { start } = {}) {
  const L = LEVELS[level] ?? LEVELS[2];
  return {
    level: LEVELS[level] ? level : 2,
    map: levelMap(level),
    start: STARTS.includes(start) ? start : "office",
    firewalls: [], // link ids
    dmz: [], // node ids
    budget: { firewalls: L.firewalls, dmz: L.dmz },
    timeSec: L.timeSec,
  };
}

/** Add or remove a firewall on a link (within the budget). */
export function toggleFirewall(round, linkId) {
  if (!round.map.links.some((l) => l.id === linkId)) return round;
  if (round.firewalls.includes(linkId)) return { ...round, firewalls: round.firewalls.filter((id) => id !== linkId) };
  if (round.firewalls.length >= round.budget.firewalls) return round;
  return { ...round, firewalls: [...round.firewalls, linkId] };
}

/** Move a shared server into the DMZ or back (within the budget). */
export function toggleDmz(round, nodeId) {
  const node = round.map.nodes.find((n) => n.id === nodeId);
  if (!node?.dmzable) return round;
  if (round.dmz.includes(nodeId)) return { ...round, dmz: round.dmz.filter((id) => id !== nodeId) };
  if (round.dmz.length >= round.budget.dmz) return round;
  return { ...round, dmz: [...round.dmz, nodeId] };
}

const neighbours = (round, id) =>
  round.map.links
    .filter((l) => !round.firewalls.includes(l.id) && (l.a === id || l.b === id))
    .map((l) => (l.a === id ? l.b : l.a));

/**
 * Breadth-first search from `from`. A DMZ server can be reached but is
 * never passed through (unless the search starts there).
 * @returns {Map<string, string|null>} node → the node it was reached from
 */
export function reach(round, from) {
  const came = new Map([[from, null]]);
  const queue = [from];
  while (queue.length) {
    const id = queue.shift();
    if (id !== from && round.dmz.includes(id)) continue;
    for (const next of neighbours(round, id)) {
      if (came.has(next)) continue;
      came.set(next, id);
      queue.push(next);
    }
  }
  return came;
}

const isOt = (round, id) => round.map.nodes.find((n) => n.id === id)?.zone === "ot";

/**
 * Run the attack. `path` is the route to the first control system the
 * attacker reaches (for the animation), or null if it is stopped;
 * `reached` lists every machine it got onto.
 */
export function attack(round) {
  const came = reach(round, round.start);
  const reached = [...came.keys()];
  const target = reached.find((id) => isOt(round, id));
  let path = null;
  if (target) {
    path = [];
    for (let id = target; id; id = came.get(id)) path.unshift(id);
  }
  return { reached, path, otReached: reached.filter((id) => isOt(round, id)) };
}

/** Business flows the player's changes cut. */
export function brokenFlows(round) {
  return round.map.flows.filter((f) => !reach(round, f.a).has(f.b));
}

/** Score 0–1000. A win (OT safe, plant working) is 700+, anything else < 600. */
export function scoreRound(round) {
  const { otReached } = attack(round);
  const broken = brokenFlows(round);
  const otTotal = round.map.nodes.filter((n) => n.zone === "ot").length;
  if (otReached.length === 0 && broken.length === 0) {
    const spare = round.budget.firewalls - round.firewalls.length;
    return Math.round(700 + 300 * (spare / round.budget.firewalls));
  }
  const safeShare = (otTotal - otReached.length) / otTotal;
  const flowShare = (round.map.flows.length - broken.length) / round.map.flows.length;
  return Math.round(250 * safeShare + 250 * flowShare);
}

export const isWin = (score) => score >= WIN_SCORE;

/** One known-good plan per level (used by the tests and the debrief). */
export function solution(level) {
  const plans = {
    1: { firewalls: ["files-ews"], dmz: ["historian"] },
    2: { firewalls: ["files-ews", "office-laptop"], dmz: ["historian", "vendor"] },
    3: { firewalls: ["files-ews", "office-laptop", "office-controller"], dmz: ["historian", "vendor"] },
  };
  return plans[level];
}
