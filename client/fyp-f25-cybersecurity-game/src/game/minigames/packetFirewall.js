// ============================================================
// packetFirewall.js — Packet Firewall rules (scenario #18). Pure, tested.
// Packets race along a lane toward the firewall. The player blocks
// or allows each one by the rules on screen; a packet that reaches
// the gate undecided goes through (allowed). The rules are shown the
// whole time, so judging here gives instant feedback without
// leaking anything the player can't already see.
//
// Score: 900 × the share of packets judged right, plus up to 100 for
// the longest streak. A win is a score of 600+ (the scenario's pass
// mark), e.g. two thirds right.
// ============================================================

import { seededRng, shuffle } from "./rng";

export const LEVELS = Object.freeze({
  1: { name: "Easy", packets: 20, speed: 95, gap: 2.0, rules: 1, detail: "20 packets · 1 rule" },
  2: { name: "Normal", packets: 28, speed: 135, gap: 1.5, rules: 2, detail: "28 packets · 2 rules · faster" },
  3: { name: "Hard", packets: 36, speed: 175, gap: 1.15, rules: 3, detail: "36 packets · 3 rules · fastest" },
});

export const WIN_SCORE = 600;
const ADMINS = ["s.admin", "administrator", "root", "ceo.office"];
const STAFF = ["a.qureshi", "m.ali", "h.raza", "n.akhtar", "t.iqbal", "r.hussain"];

/**
 * The rules for a level, in the order they are added. `test` says
 * whether the rule blocks a packet.
 */
export function rulesFor(level, { attacker = "185.220.101", service = "VPN" } = {}) {
  const all = [
    { id: "attacker-net", text: `Block everything from ${attacker}.x`, test: (p) => p.src.startsWith(`${attacker}.`) },
    { id: "admin-outside", text: "Block admin logins from outside 10.x", test: (p) => p.kind === "LOGIN" && ADMINS.includes(p.user) && !p.src.startsWith("10.") },
    { id: "telnet", text: "Block anything to port 23 (old remote access)", test: (p) => p.port === 23 },
  ];
  const L = LEVELS[level] ?? LEVELS[2];
  return { service, list: all.slice(0, L.rules) };
}

export const shouldBlock = (packet, rules) => rules.list.some((r) => r.test(packet));

const octet = (rng) => 2 + Math.floor(rng() * 250);

/** Build one packet of a given flavour (bad ones match exactly one active rule). */
function makePacket(flavour, i, rng, { attacker, port }) {
  const base = { id: `p${i}`, port: Number(port) || 443 };
  switch (flavour) {
    case "attacker":
      return { ...base, src: `${attacker}.${octet(rng)}`, kind: "LOGIN", user: rng() < 0.6 ? ADMINS[0] : STAFF[Math.floor(rng() * STAFF.length)] };
    case "admin-outside":
      return { ...base, src: `${45 + Math.floor(rng() * 150)}.${octet(rng)}.${octet(rng)}.${octet(rng)}`, kind: "LOGIN", user: ADMINS[Math.floor(rng() * ADMINS.length)] };
    case "telnet":
      return { ...base, port: 23, src: `10.0.${octet(rng)}.${octet(rng)}`, kind: "REMOTE", user: STAFF[Math.floor(rng() * STAFF.length)] };
    case "staff-login":
      return { ...base, src: `10.0.${octet(rng)}.${octet(rng)}`, kind: "LOGIN", user: STAFF[Math.floor(rng() * STAFF.length)] };
    case "admin-inside":
      return { ...base, src: `10.0.${octet(rng)}.${octet(rng)}`, kind: "LOGIN", user: ADMINS[0] };
    case "web":
    default:
      return { ...base, src: `10.0.${octet(rng)}.${octet(rng)}`, kind: rng() < 0.5 ? "WEB" : "MAIL", user: STAFF[Math.floor(rng() * STAFF.length)] };
  }
}

/**
 * A seeded wave: about half bad packets spread over the active rules,
 * the rest normal staff traffic (including look-alikes such as an
 * admin logging in from inside the office).
 */
export function createRound(level = 2, params = {}, seed = Date.now()) {
  const L = LEVELS[level] ?? LEVELS[2];
  const rng = seededRng(seed);
  const rules = rulesFor(level, params);
  const badFlavours = ["attacker", "admin-outside", "telnet"].slice(0, L.rules);
  const goodFlavours = level >= 2 ? ["staff-login", "web", "admin-inside"] : ["staff-login", "web"];
  const bad = Math.round(L.packets * 0.5);
  const flavours = shuffle(
    Array.from({ length: L.packets }, (_, i) => (i < bad ? badFlavours[i % badFlavours.length] : goodFlavours[i % goodFlavours.length])),
    rng,
  );
  const packets = flavours.map((f, i) => {
    const p = makePacket(f, i, rng, { attacker: params.attacker ?? "185.220.101", port: params.port });
    return { ...p, bad: shouldBlock(p, rules), at: i * L.gap };
  });
  return { level, rules, packets, speed: L.speed, decided: {}, right: 0, wrong: 0, streak: 0, best: 0, timeSec: Math.ceil(L.packets * L.gap + 700 / L.speed + 4) };
}

/**
 * Block or allow a packet (reaching the gate counts as "allow").
 * @returns {{ round, correct: boolean|null }} null when already decided
 */
export function decide(round, id, action) {
  const p = round.packets.find((x) => x.id === id);
  if (!p || round.decided[id] || !["block", "allow"].includes(action)) return { round, correct: null };
  const correct = (action === "block") === p.bad;
  const streak = correct ? round.streak + 1 : 0;
  return {
    correct,
    round: {
      ...round,
      decided: { ...round.decided, [id]: action },
      right: round.right + (correct ? 1 : 0),
      wrong: round.wrong + (correct ? 0 : 1),
      streak,
      best: Math.max(round.best, streak),
    },
  };
}

export const isDone = (round) => Object.keys(round.decided).length >= round.packets.length;

/** 0–1000: 900 × right / total, plus up to 100 for the best streak. */
export function scoreRound(round) {
  const total = round.packets.length || 1;
  const base = (round.right / total) * 900;
  const streak = Math.min(1, round.best / total) * 100;
  return Math.round(Math.min(1000, base + streak));
}

export const isWin = (round) => scoreRound(round) >= WIN_SCORE;
