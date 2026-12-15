// ============================================================
// levelPolicy.js — which levels the picker offers. A scenario can
// force one (params.level: #25 is Red-Flag Hunt on Hard) and New
// Game+ forces Hard everywhere (the server adds params.level = 3).
// ============================================================

/**
 * @param {[number, string, string][]} levels [level, name, detail]
 * @param {unknown} forced params.level
 */
export function offeredLevels(levels, forced) {
  const only = levels.filter(([level]) => level === Number(forced));
  return only.length ? only : levels;
}
