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

/**
 * A Decision's in-world screen → the viewer's props. Scenario vars are
 * strings, so a web page's `fields` arrive "|"-separated and `ssl` as
 * "true" / "false".
 */
export function screenView(screen) {
  if (!screen?.view) return null;
  const view = { ...screen.view };
  if (screen.kind === "webpage") {
    if (typeof view.fields === "string") view.fields = view.fields.split("|").map((f) => f.trim()).filter(Boolean);
    if (typeof view.ssl === "string") view.ssl = view.ssl === "true";
  }
  if (screen.kind === "email" && !Array.isArray(view.attachments)) view.attachments = [];
  return { kind: screen.kind, view };
}

/**
 * After an unsafe Decision with a recovery stage (#11) the encounter
 * goes on as a mini-game: the active defence becomes that game.
 */
export function withRecovery(active, recovery) {
  if (!recovery) return active;
  return { ...active, defence: { type: "M", gameId: recovery.gameId, prompt: recovery.prompt, params: recovery.params ?? {}, recovery: true } };
}

/** Toast for a phone attack, by app. */
export function notificationToast(n) {
  switch (n.app) {
    case "calls":
      return `📞 Incoming call: ${n.from} — press P`;
    case "authenticator":
      return `🔐 Sign-in request: ${n.from} — press P`;
    case "mail":
      return `✉️ New email from ${n.from} — press P`;
    default:
      return `💬 New message from ${n.from} — press P`;
  }
}

/** Keep only preset option ids the Decision really offers. */
export function presetPicks(options = [], preset = []) {
  const ids = new Set(options.map((o) => o.id));
  return preset.filter((id) => ids.has(id));
}

/** Shop card line for what an upgrade does to one scenario. */
export function effectLine({ title, damage }) {
  return damage === 0 ? `${title} — no damage at all` : `${title} — damage cut to ${damage}%`;
}
