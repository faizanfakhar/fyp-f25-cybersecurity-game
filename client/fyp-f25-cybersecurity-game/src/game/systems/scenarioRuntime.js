// ============================================================
// scenarioRuntime.js — pure helpers for systems/ScenarioRunner.js.
// Unit tested; no stores, no network.
// ============================================================

/** Server meters → the HUD's names. */
export function meterView(meters = {}) {
  const view = {};
  if (Number.isFinite(meters.security)) view.securityHealth = meters.security;
  if (Number.isFinite(meters.money)) view.bankBalance = meters.money;
  if (Number.isFinite(meters.privacy)) view.privacy = meters.privacy;
  return view;
}

/** Does using this interactable start the armed encounter? */
export function triggerMatches(armed, interactId) {
  return Boolean(armed && armed.staging?.trigger === "interact" && armed.staging.target === interactId);
}

/** Milliseconds before a timed trigger fires, or null for interact triggers. */
export function triggerDelayMs(armed) {
  const t = armed?.staging?.trigger;
  if (t !== "phone" && t !== "enter") return null;
  return Math.max(0, (armed.staging.delaySec ?? 0) * 1000);
}

/** The phone notification a phone-triggered attack shows. */
export function phoneNotification(armed) {
  const { app, from, preview } = armed.staging;
  return { app, from, text: preview, encounterId: armed.id };
}

/** Transcript after the player answers the current talk node. */
export function advanceTalk(talk, choiceId, nextNode) {
  const choice = talk.node.choices.find((c) => c.id === choiceId);
  return {
    node: nextNode,
    transcript: [
      ...talk.transcript,
      { speaker: talk.node.speaker, text: talk.node.text },
      { you: true, text: choice?.text ?? "" },
    ],
  };
}

/** Body for a Decision answer, validated against the select mode. */
export function decisionBody(select, optionIds) {
  const ids = [...new Set(optionIds)];
  if (ids.length === 0) return null;
  if (select === "one" && ids.length !== 1) return null;
  return { optionIds: ids };
}
