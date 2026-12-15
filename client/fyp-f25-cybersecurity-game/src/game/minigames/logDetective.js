// ============================================================
// logDetective.js — Log Detective rules (scenario #17). Pure, tested.
// A SIEM log arrives as lines "time|level|source|user|event" WITHOUT
// the answer. The player reads them in time order, can "pivot" on a
// source or user to highlight every line that shares it, and marks
// the lines that belong to the attack. The server scores the marks
// (hits minus half per false alarm), so the client keeps no score.
// ============================================================

export const LEVELS = Object.freeze({
  1: { name: "Easy", timeSec: 120, showLevel: true, detail: "120 seconds · severity shown" },
  2: { name: "Normal", timeSec: 90, showLevel: true, detail: "90 seconds · severity shown" },
  3: { name: "Hard", timeSec: 60, showLevel: false, detail: "60 seconds · no severity column: attackers rarely look critical" },
});

export const FIELDS = Object.freeze(["time", "level", "source", "user", "event"]);

/** "11:02:47|warning|185.220.101.42|s.admin|3 failed logins" → fields. */
export function parseLine(text = "") {
  const [time = "", level = "", source = "", user = "", ...rest] = String(text).split("|");
  return { time: time.trim(), level: level.trim().toLowerCase(), source: source.trim(), user: user.trim(), event: rest.join("|").trim() };
}

/** "HH:MM:SS" → seconds since midnight (unknown formats sort last). */
export function timeKey(time) {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(time);
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3] ?? 0) : Number.MAX_SAFE_INTEGER;
}

/**
 * @param {{ kind, header, segments: { id, text }[] }} hunt  (no flags)
 * @returns rows in time order, nothing marked, no pivot
 */
export function createRound(hunt, level = 2) {
  const L = LEVELS[level] ?? LEVELS[2];
  const rows = (hunt?.segments ?? [])
    .map(({ id, text }, i) => ({ id, i, ...parseLine(text) }))
    .sort((a, b) => timeKey(a.time) - timeKey(b.time) || a.i - b.i)
    .map(({ i: _i, ...row }) => row);
  return {
    header: hunt?.header ?? {},
    rows,
    marked: [],
    pivot: null, // { field: "source" | "user", value }
    showLevel: L.showLevel,
    timeSec: L.timeSec,
  };
}

/** Mark or unmark a line; unknown ids are ignored. */
export function toggleMark(round, id) {
  if (!round.rows.some((r) => r.id === id)) return round;
  const marked = round.marked.includes(id) ? round.marked.filter((m) => m !== id) : [...round.marked, id];
  return { ...round, marked };
}

/** Highlight every line with this source / user; the same pivot again clears it. */
export function setPivot(round, field, value) {
  if (!["source", "user"].includes(field) || !value) return round;
  const same = round.pivot?.field === field && round.pivot.value === value;
  return { ...round, pivot: same ? null : { field, value } };
}

/** Ids of the lines the current pivot highlights. */
export function pivotIds(round) {
  if (!round.pivot) return [];
  return round.rows.filter((r) => r[round.pivot.field] === round.pivot.value).map((r) => r.id);
}

/** What goes to the server with the result summary. */
export function resultExtra(round) {
  return { picks: [...round.marked] };
}
