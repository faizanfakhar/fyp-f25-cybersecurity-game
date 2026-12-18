// ============================================================
// ScenarioRunner.js — runs CyberCity encounters on the client.
// Plain JS (no React, no Phaser): talks to the API, the EventBus
// and the stores. The server judges everything; this only moves
// the encounter through its steps and shows the server's answers.
//
//   location entered ─▶ arm (POST /director/next)
//   trigger fires    ─▶ phone SMS / call, a timer, or using the
//                       staged object (E)
//   begin            ─▶ POST /encounters/:id/begin, defence UI opens
//   respond          ─▶ POST .../respond or .../minigame
//                       (a Talk may take several)
//   debrief closed   ─▶ arm the next one for this location
//
// The final event (F, #28) is one encounter with several alerts: the
// player orders them (respond {order}), then each alert is an ordinary
// D / T / M defence sent with its stepId, against a shared clock.
// ============================================================

import EventBus from "../engine/EventBus";
import { EVENTS } from "../engine/events";
import * as defaultApi from "../../services/apiService";
import { useEncounterStore, ENCOUNTER_PHASE as P } from "../store/encounterStore";
import { usePlayerStore } from "../store/playerStore";
import { useWorldStore } from "../store/worldStore";
import { useTutorialStore } from "../store/tutorialStore";
import { usePhoneStore } from "../store/phoneStore";
import { useSessionStore, SESSION_STATUS } from "../store/sessionStore";
import {
  meterView, triggerMatches, triggerDelayMs, phoneNotification, advanceTalk, withRecovery, notificationToast,
  finalNotification, stepActive,
} from "./scenarioRuntime";

const NAMES = { home: "Home", street: "The Street", mail: "Mail Centre", bank: "SecureBank", office: "Nexus Corp", hospital: "City Hospital", plant: "Power Plant" };

export default class ScenarioRunner {
  /**
   * @param {{ api?: object, bus?: object, timers?: { set: Function, clear: Function } }} [deps]
   */
  constructor({ api = defaultApi, bus = EventBus, timers } = {}) {
    this.api = api;
    this.bus = bus;
    this.timers = timers ?? { set: (fn, ms) => setTimeout(fn, ms), clear: (t) => clearTimeout(t) };
    this.location = null;
    this.timer = null;
    this.finalTimer = null;
    this.seq = 0; // drops answers to stale requests after a location change
    this.unsubs = [];
  }

  get state() {
    return useEncounterStore.getState();
  }

  patch(partial) {
    useEncounterStore.getState().patch(partial);
  }

  start() {
    const on = (event, fn) => this.unsubs.push(this.bus.on(event, fn));
    on(EVENTS.LOCATION_CHANGED, ({ id }) => this.onLocation(id));
    on(EVENTS.INTERACT, (item) => this.onInteract(item));
    on(EVENTS.ENCOUNTER_BEGIN_REQUEST, ({ id, preset, submit }) => this.begin(id, { preset, submit }));
    on(EVENTS.ENCOUNTER_RESPOND, (body) => this.respond(body));
    on(EVENTS.MINIGAME_RESULT, (result) => this.respond(result, { miniGame: true }));
    on(EVENTS.ENCOUNTER_DEFER, () => this.defer());
    on(EVENTS.ENCOUNTER_CLOSE, () => this.close());
    on(EVENTS.ENDING_CLOSE, () => this.closeEnding());
    on(EVENTS.HOTSPOT_TOGGLE, ({ id }) => useEncounterStore.getState().toggleFlag(id));
    on(EVENTS.RECONNECT, () => this.reconnect());
    return this.refreshWorld();
  }

  stop() {
    this.unsubs.forEach((u) => u());
    this.unsubs = [];
    this.clearTimer();
    this.clearFinalTimer();
    this.seq += 1;
  }

  // ── World state ────────────────────────────────────────────
  async refreshWorld() {
    try {
      const world = await this.api.fetchWorldState();
      this.applyWorld(world);
      useTutorialStore.getState().decide(world.stars);
      this.patch({ online: true });
    } catch (err) {
      useTutorialStore.getState().decide(undefined);
      this.goOffline(err);
    }
  }

  /** The offline banner's Retry: reload the world, then arm the current location again. */
  async reconnect() {
    await this.refreshWorld();
    if (this.state.online && this.location && this.state.phase === P.IDLE && !this.state.armed) this.arm(this.location);
  }

  applyWorld(world) {
    if (world.meters) usePlayerStore.getState().setMeters(meterView(world.meters));
    if (world.unlockedLocations) useWorldStore.getState().setUnlocked(world.unlockedLocations);
  }

  goOffline(err) {
    if (this.state.online) {
      useWorldStore.getState().showToast("Attacks are offline: the game server could not be reached.");
    }
    this.patch({ online: false, error: err?.message ?? String(err) });
  }

  // ── Arming ─────────────────────────────────────────────────
  onLocation(id) {
    this.location = id;
    this.clearTimer();
    if (this.state.phase !== P.IDLE) return; // finish the open one first
    this.patch({ armed: null, live: false });
    this.arm(id);
  }

  async arm(location) {
    const seq = ++this.seq;
    try {
      const { encounter } = await this.api.fetchNextEncounter(location);
      if (seq !== this.seq || location !== this.location) return;
      this.patch({ armed: encounter, live: false, online: true });
      if (encounter) this.schedule(encounter);
    } catch (err) {
      if (seq === this.seq) this.goOffline(err);
    }
  }

  schedule(armed) {
    const delay = triggerDelayMs(armed);
    if (delay === null) return;
    this.timer = this.timers.set(() => {
      this.timer = null;
      if (this.state.armed?.id !== armed.id || this.state.phase !== P.IDLE) return;
      if (armed.staging.trigger === "enter") this.begin(armed.id);
      else this.ring(armed);
    }, delay);
  }

  clearTimer() {
    if (this.timer !== null) this.timers.clear(this.timer);
    this.timer = null;
  }

  /** A phone attack arrives: notification + toast; the phone app starts it. */
  ring(armed) {
    const n = phoneNotification(armed);
    const phone = usePhoneStore.getState();
    if (!phone.notifications.some((x) => x.encounterId === armed.id)) phone.notify(n);
    useWorldStore.getState().showToast(notificationToast(n));
    this.patch({ live: true });
  }

  onInteract(item) {
    if (item.id === "bank:upgrades") {
      this.bus.emit(EVENTS.SHOP_OPEN);
      return;
    }
    if (this.state.phase === P.IDLE && triggerMatches(this.state.armed, item.id)) this.begin(this.state.armed.id);
  }

  // ── Running ────────────────────────────────────────────────
  /**
   * @param {{ preset?: string[], submit?: boolean }} [opts] a Decision
   *   answered from outside the panel (Authenticator Approve / Deny):
   *   `preset` pre-ticks options, `submit` sends them straight away.
   */
  async begin(id, { preset, submit = false } = {}) {
    const { armed, phase } = this.state;
    if (phase !== P.IDLE || !armed || armed.id !== id) return;
    this.clearTimer();
    this.patch({ phase: P.SENDING, error: null, live: true });
    this.openUi();
    try {
      const begun = await this.api.beginEncounter(id);
      if (begun.defence.type === "F") {
        this.beginFinal(begun);
        return;
      }
      // A Decision that already went wrong resumes in its recovery game.
      const active = withRecovery(begun, begun.defence.recovery);
      const talk = active.defence.type === "T" ? { node: active.defence.node, transcript: [] } : null;
      this.patch({ phase: P.DEFENCE, active, talk, flagged: [], result: null, preset: preset ?? [] });
      usePhoneStore.getState().resolveEncounter(id);
      if (active.defence.type === "D" && active.defence.screen && armed.staging?.target) {
        this.bus.emit(EVENTS.SCREEN_FOCUS, { target: armed.staging.target });
      }
      if (submit && active.defence.type === "D" && preset?.length) {
        await this.respond({ optionIds: preset });
        return;
      }
      if (active.defence.type === "I") {
        this.bus.emit(EVENTS.INVESTIGATE_START, { target: active.defence.target, hotspots: active.defence.hotspots });
      }
    } catch (err) {
      this.patch({ phase: P.IDLE, error: err.message });
      useWorldStore.getState().showToast(`Could not start: ${err.message}`);
      this.closeUi();
    }
  }

  async respond(body, { miniGame = false } = {}) {
    const { active, phase, talk } = this.state;
    if (phase !== P.DEFENCE || !active) return;
    if (active.stepId) body = { ...body, stepId: active.stepId }; // an alert of the final event
    this.patch({ phase: P.SENDING, error: null });
    try {
      const out = miniGame
        ? await this.api.submitMiniGameResult(active.id, body)
        : await this.api.respondEncounter(active.id, body);
      if (this.state.phase === P.DEBRIEF) return; // the final event's clock ran out meanwhile
      if (!out.done && out.step) {
        this.nextAlert(out.step, active.stepId);
        return;
      }
      if (!out.done && out.recovery) {
        // #11: the attachment was opened; contain it in a mini-game.
        this.bus.emit(EVENTS.SCREEN_FOCUS_END);
        this.patch({ phase: P.DEFENCE, active: withRecovery(active, out.recovery) });
        return;
      }
      if (!out.done) {
        this.patch({ phase: P.DEFENCE, talk: advanceTalk(talk, body.choiceId, out.node) });
        return;
      }
      this.finish(out.result);
    } catch (err) {
      this.patch({ phase: P.DEFENCE, error: err.message });
    }
  }

  finish(result) {
    this.clearFinalTimer();
    const final = this.state.final;
    if (final) {
      for (const a of final.alerts) usePhoneStore.getState().resolveFinal(a.id);
      this.patch({ final: null });
    }
    if (this.state.active?.defence.type === "I") this.bus.emit(EVENTS.INVESTIGATE_END);
    this.bus.emit(EVENTS.SCREEN_FOCUS_END);
    this.patch({ phase: P.DEBRIEF, result, armed: null, live: false });
    this.applyWorld({ meters: result.meters });
    if (result.newlyUnlocked?.length) {
      const names = result.newlyUnlocked.map((id) => NAMES[id] ?? id).join(", ");
      useWorldStore.getState().showToast(`🔓 Unlocked: ${names}`);
    }
    this.refreshWorld();
  }

  /** Leave an encounter for later (e.g. a mini-game not built yet). It stays open on the server. */
  defer() {
    if (this.state.phase !== P.DEFENCE || this.state.final) return; // the city-wide alert can't wait
    if (this.state.active?.defence.type === "I") this.bus.emit(EVENTS.INVESTIGATE_END);
    this.bus.emit(EVENTS.SCREEN_FOCUS_END);
    this.patch({ phase: P.IDLE, active: null, talk: null, flagged: [], live: false });
    this.closeUi();
  }

  close() {
    if (this.state.phase !== P.DEBRIEF) return;
    const gameComplete = Boolean(this.state.result?.gameComplete);
    this.patch({ phase: P.IDLE, active: null, talk: null, flagged: [], result: null });
    if (gameComplete) {
      // The story is over: ending cutscene, results and credits (EndingOverlay).
      this.patch({ ending: true });
      this.bus.emit(EVENTS.GAME_ENDING);
      return;
    }
    this.closeUi();
    if (this.location) this.arm(this.location);
  }

  /** The ending was closed (back to the city, or New Game+ started). */
  closeEnding() {
    this.patch({ ending: false });
    this.closeUi();
    this.refreshWorld();
    if (this.location) this.arm(this.location);
  }

  // ── Final event (F) ────────────────────────────────────────
  beginFinal(begun) {
    const d = begun.defence;
    const endsAt = Date.now() + d.secondsLeft * 1000;
    const prior = this.state.final?.begun.id === begun.id ? this.state.final : null;
    const alerts = d.steps.map((st) => ({ ...st, done: prior?.alerts.find((a) => a.id === st.id)?.done ?? false }));
    // Every alert lands on the phone at once (once per run).
    const phone = usePhoneStore.getState();
    for (const st of d.steps) {
      if (!phone.notifications.some((n) => n.finalStep === st.id && !n.handled)) phone.notify(finalNotification(st));
    }
    usePhoneStore.getState().resolveEncounter(begun.id);
    const step = d.current;
    const active = step ? stepActive(begun, step) : begun;
    this.patch({
      phase: P.DEFENCE,
      active,
      talk: step?.defence.type === "T" ? { node: step.defence.node, transcript: [] } : null,
      flagged: [],
      result: null,
      preset: [],
      final: { begun, endsAt, alerts },
    });
    this.clearFinalTimer();
    this.finalTimer = this.timers.set(() => this.finalTimeUp(), Math.max(0, endsAt - Date.now()) + 300);
  }

  /** One alert handled: show the next one. */
  nextAlert(step, doneId) {
    const final = this.state.final;
    const alerts = final.alerts.map((a) => (a.id === doneId ? { ...a, done: true } : a));
    if (doneId) usePhoneStore.getState().resolveFinal(doneId);
    this.bus.emit(EVENTS.SCREEN_FOCUS_END);
    this.patch({
      phase: P.DEFENCE,
      active: stepActive(final.begun, step),
      talk: step.defence.type === "T" ? { node: step.defence.node, transcript: [] } : null,
      flagged: [],
      final: { ...final, alerts },
    });
    if (doneId) useWorldStore.getState().showToast(`Next alert: ${step.title}`);
  }

  /** The clock ran out: whatever was not handled is a breach. */
  async finalTimeUp(attempt = 0) {
    this.finalTimer = null;
    const { final, phase } = this.state;
    if (!final || phase === P.DEBRIEF) return;
    this.bus.emit(EVENTS.MINIGAME_ABORT);
    try {
      const out = await this.api.respondEncounter(final.begun.id, { timeout: true });
      if (out.done) this.finish(out.result);
    } catch (err) {
      // The server's clock may be a moment behind: try again shortly.
      if (attempt < 3) this.finalTimer = this.timers.set(() => this.finalTimeUp(attempt + 1), 1500);
      else this.patch({ phase: P.DEFENCE, error: err.message });
    }
  }

  clearFinalTimer() {
    if (this.finalTimer !== null) this.timers.clear(this.finalTimer);
    this.finalTimer = null;
  }

  // Freeze the player while a defence UI is up (like the phone).
  openUi() {
    usePhoneStore.getState().setOpen(false);
    useSessionStore.getState().setStatus(SESSION_STATUS.ENCOUNTER);
    this.bus.emit(EVENTS.ENCOUNTER_UI_OPENED);
  }

  closeUi() {
    useSessionStore.getState().setStatus(SESSION_STATUS.PAUSED);
    this.bus.emit(EVENTS.ENCOUNTER_UI_CLOSED); // runs inside the click: the scene may re-lock
  }
}
