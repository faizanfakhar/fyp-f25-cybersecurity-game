import { describe, it, expect, beforeEach, vi } from "vitest";

// The runner imports apiService (Firebase) by default; tests inject a fake.
vi.mock("../../services/apiService", () => ({}));

import { createEventBus } from "../engine/EventBus";
import { EVENTS } from "../engine/events";
import ScenarioRunner from "../systems/ScenarioRunner";
import { meterView, triggerMatches, triggerDelayMs, phoneNotification, advanceTalk, decisionBody } from "../systems/scenarioRuntime";
import { useEncounterStore, ENCOUNTER_PHASE as P } from "../store/encounterStore";
import { usePlayerStore } from "../store/playerStore";
import { useWorldStore } from "../store/worldStore";
import { usePhoneStore } from "../store/phoneStore";
import { useSessionStore, SESSION_STATUS } from "../store/sessionStore";

describe("scenarioRuntime", () => {
  it("maps server meters to HUD names, skipping missing ones", () => {
    expect(meterView({ security: 80, money: 1000, privacy: 70 })).toEqual({ securityHealth: 80, bankBalance: 1000, privacy: 70 });
    expect(meterView({ money: 5 })).toEqual({ bankBalance: 5 });
  });

  it("matches interact triggers only on their target", () => {
    const armed = { staging: { trigger: "interact", target: "street:usb" } };
    expect(triggerMatches(armed, "street:usb")).toBe(true);
    expect(triggerMatches(armed, "street:atm")).toBe(false);
    expect(triggerMatches({ staging: { trigger: "phone" } }, "street:usb")).toBe(false);
    expect(triggerMatches(null, "x")).toBe(false);
  });

  it("delays phone and enter triggers; interact has none", () => {
    expect(triggerDelayMs({ staging: { trigger: "phone", delaySec: 6 } })).toBe(6000);
    expect(triggerDelayMs({ staging: { trigger: "enter", delaySec: 0 } })).toBe(0);
    expect(triggerDelayMs({ staging: { trigger: "interact" } })).toBeNull();
  });

  it("builds the phone notification from the staging", () => {
    const n = phoneNotification({ id: "e1", staging: { trigger: "phone", app: "calls", from: "Bank", preview: "Incoming call" } });
    expect(n).toEqual({ app: "calls", from: "Bank", text: "Incoming call", encounterId: "e1" });
  });

  it("adds the caller's line and the reply to the transcript", () => {
    const talk = { node: { id: "a", speaker: "caller", text: "Hi", choices: [{ id: "x", text: "Who is this?" }] }, transcript: [] };
    const next = advanceTalk(talk, "x", { id: "b" });
    expect(next.node.id).toBe("b");
    expect(next.transcript).toEqual([{ speaker: "caller", text: "Hi" }, { you: true, text: "Who is this?" }]);
  });

  it("validates decision bodies", () => {
    expect(decisionBody("one", [])).toBeNull();
    expect(decisionBody("one", ["a", "b"])).toBeNull();
    expect(decisionBody("many", ["a", "b", "a"])).toEqual({ optionIds: ["a", "b"] });
  });
});

// ── ScenarioRunner with a fake API, bus and timers ───────────
const flush = () => new Promise((r) => setTimeout(r, 0));

function fakeApi(overrides = {}) {
  return {
    fetchWorldState: vi.fn(async () => ({ meters: { security: 90, money: 40000, privacy: 80 }, unlockedLocations: ["home", "street"] })),
    fetchNextEncounter: vi.fn(async () => ({ encounter: { id: "e1", staging: { trigger: "interact", target: "street:usb" } } })),
    beginEncounter: vi.fn(async (id) => ({ id, title: "Lost and found", cyberSense: true, defence: { type: "D", select: "one", options: [] } })),
    respondEncounter: vi.fn(async () => ({
      done: true,
      result: { outcome: "blocked", stars: 3, meters: { security: 90, money: 40000, privacy: 80 }, newlyUnlocked: ["mail"], debrief: {} },
    })),
    submitMiniGameResult: vi.fn(),
    ...overrides,
  };
}

function fakeTimers() {
  const pending = new Map();
  let id = 0;
  return {
    set: (fn, ms) => { pending.set(++id, { fn, ms }); return id; },
    clear: (t) => pending.delete(t),
    fireAll: () => { const all = [...pending.values()]; pending.clear(); all.forEach((p) => p.fn()); },
    pending,
  };
}

describe("ScenarioRunner", () => {
  let bus;
  let api;
  let timers;
  let runner;

  beforeEach(async () => {
    for (const s of [useEncounterStore, usePlayerStore, useWorldStore, usePhoneStore, useSessionStore]) s.getState().reset();
    useSessionStore.getState().setStatus(SESSION_STATUS.PLAYING);
    bus = createEventBus();
    api = fakeApi();
    timers = fakeTimers();
    runner = new ScenarioRunner({ api, bus, timers });
    await runner.start();
  });

  it("applies the server's world state on start", () => {
    expect(usePlayerStore.getState().meters.securityHealth).toBe(90);
    expect(useWorldStore.getState().unlocked).toEqual(["home", "street"]);
  });

  it("arms on entering a location and begins when the staged object is used", async () => {
    bus.emit(EVENTS.LOCATION_CHANGED, { id: "street" });
    await flush();
    expect(api.fetchNextEncounter).toHaveBeenCalledWith("street");
    expect(useEncounterStore.getState().armed.id).toBe("e1");

    const opened = vi.fn();
    bus.on(EVENTS.ENCOUNTER_UI_OPENED, opened);
    bus.emit(EVENTS.INTERACT, { id: "street:atm" });
    expect(api.beginEncounter).not.toHaveBeenCalled();
    bus.emit(EVENTS.INTERACT, { id: "street:usb" });
    await flush();
    expect(api.beginEncounter).toHaveBeenCalledWith("e1");
    expect(opened).toHaveBeenCalled();
    expect(useSessionStore.getState().status).toBe(SESSION_STATUS.ENCOUNTER);
    expect(useEncounterStore.getState().phase).toBe(P.DEFENCE);
  });

  it("judges, shows the debrief, then re-arms when it is closed", async () => {
    bus.emit(EVENTS.LOCATION_CHANGED, { id: "street" });
    await flush();
    bus.emit(EVENTS.INTERACT, { id: "street:usb" });
    await flush();
    bus.emit(EVENTS.ENCOUNTER_RESPOND, { optionIds: ["hand-in"] });
    await flush();
    const s = useEncounterStore.getState();
    expect(s.phase).toBe(P.DEBRIEF);
    expect(s.result.stars).toBe(3);
    expect(useWorldStore.getState().toast.text).toMatch(/Mail Centre/);

    const closed = vi.fn();
    bus.on(EVENTS.ENCOUNTER_UI_CLOSED, closed);
    bus.emit(EVENTS.ENCOUNTER_CLOSE);
    await flush();
    expect(closed).toHaveBeenCalled();
    expect(useEncounterStore.getState().phase).toBe(P.IDLE);
    expect(api.fetchNextEncounter).toHaveBeenCalledTimes(2);
  });

  it("phone attacks ring after their delay and start from the phone", async () => {
    api.fetchNextEncounter.mockResolvedValueOnce({
      encounter: { id: "e2", staging: { trigger: "phone", app: "messages", delaySec: 6, from: "SwiftPost", preview: "Parcel on hold" } },
    });
    bus.emit(EVENTS.LOCATION_CHANGED, { id: "home" });
    await flush();
    expect([...timers.pending.values()][0].ms).toBe(6000);
    timers.fireAll();
    const note = usePhoneStore.getState().notifications.find((n) => n.encounterId === "e2");
    expect(note.from).toBe("SwiftPost");
    expect(useEncounterStore.getState().live).toBe(true);

    bus.emit(EVENTS.ENCOUNTER_BEGIN_REQUEST, { id: "e2" });
    await flush();
    expect(api.beginEncounter).toHaveBeenCalledWith("e2");
    expect(usePhoneStore.getState().notifications.find((n) => n.encounterId === "e2").handled).toBe(true);
  });

  it("leaving a location cancels its pending trigger and ignores late answers", async () => {
    let release;
    api.fetchNextEncounter.mockImplementationOnce(() => new Promise((r) => { release = r; }));
    bus.emit(EVENTS.LOCATION_CHANGED, { id: "home" });
    bus.emit(EVENTS.LOCATION_CHANGED, { id: "street" });
    release({ encounter: { id: "stale", staging: { trigger: "interact", target: "home:laptop" } } });
    await flush();
    expect(useEncounterStore.getState().armed.id).toBe("e1");
  });

  it("walks a talk one node at a time", async () => {
    api.beginEncounter.mockResolvedValueOnce({
      id: "e1", title: "Call", defence: { type: "T", caller: {}, node: { id: "open", speaker: "caller", text: "Hello", choices: [{ id: "who", text: "Who?" }] } },
    });
    api.respondEncounter.mockResolvedValueOnce({ done: false, node: { id: "pressure", speaker: "caller", text: "Code?", choices: [] } });
    bus.emit(EVENTS.LOCATION_CHANGED, { id: "street" });
    await flush();
    bus.emit(EVENTS.INTERACT, { id: "street:usb" });
    await flush();
    bus.emit(EVENTS.ENCOUNTER_RESPOND, { nodeId: "open", choiceId: "who" });
    await flush();
    const { talk, phase } = useEncounterStore.getState();
    expect(phase).toBe(P.DEFENCE);
    expect(talk.node.id).toBe("pressure");
    expect(talk.transcript).toHaveLength(2);
  });

  it("a failed answer keeps the defence open with the error", async () => {
    api.respondEncounter.mockRejectedValueOnce(new Error("Choose exactly one option."));
    bus.emit(EVENTS.LOCATION_CHANGED, { id: "street" });
    await flush();
    bus.emit(EVENTS.INTERACT, { id: "street:usb" });
    await flush();
    bus.emit(EVENTS.ENCOUNTER_RESPOND, { optionIds: [] });
    await flush();
    expect(useEncounterStore.getState().phase).toBe(P.DEFENCE);
    expect(useEncounterStore.getState().error).toMatch(/exactly one/);
  });

  it("goes offline quietly when the server is unreachable", async () => {
    runner.stop();
    const down = fakeApi({ fetchWorldState: vi.fn(async () => { throw new Error("Failed to fetch"); }) });
    runner = new ScenarioRunner({ api: down, bus: createEventBus(), timers });
    await runner.start();
    expect(useEncounterStore.getState().online).toBe(false);
    expect(useWorldStore.getState().toast.text).toMatch(/offline/);
  });
});

// ── Phase 5: screens, recovery stage, Authenticator, shop ─────
import { screenView, withRecovery, notificationToast, presetPicks, effectLine } from "../systems/scenarioRuntime";

describe("scenarioRuntime (Phase 5)", () => {
  it("turns a web page screen's string vars into viewer props", () => {
    const s = screenView({ kind: "webpage", view: { url: "x", ssl: "false", fields: "Customer ID|Password| PIN " } });
    expect(s.view.ssl).toBe(false);
    expect(s.view.fields).toEqual(["Customer ID", "Password", "PIN"]);
    expect(screenView({ kind: "email", view: { subject: "Hi" } }).view.attachments).toEqual([]);
    expect(screenView(null)).toBeNull();
  });

  it("switches the active defence to the recovery mini-game", () => {
    const active = { id: "e1", title: "Invoice", defence: { type: "D", options: [] } };
    const next = withRecovery(active, { gameId: "ransomware-recovery", prompt: "Contain it", params: { file: "a.pdf.exe" } });
    expect(next.defence).toEqual({ type: "M", gameId: "ransomware-recovery", prompt: "Contain it", params: { file: "a.pdf.exe" }, recovery: true });
    expect(next.id).toBe("e1");
    expect(withRecovery(active, undefined)).toBe(active);
  });

  it("words the toast for each phone app", () => {
    expect(notificationToast({ app: "authenticator", from: "SecureBank app" })).toMatch(/^🔐 Sign-in request/);
    expect(notificationToast({ app: "mail", from: "Mr. Malik" })).toMatch(/^✉️ New email from Mr. Malik/);
    expect(notificationToast({ app: "calls", from: "Bank" })).toMatch(/^📞/);
  });

  it("keeps only preset options the Decision offers", () => {
    expect(presetPicks([{ id: "deny" }, { id: "approve" }], ["deny", "nope"])).toEqual(["deny"]);
  });

  it("describes upgrade effects for the shop", () => {
    expect(effectLine({ title: "MFA", damage: 0 })).toBe("MFA — no damage at all");
    expect(effectLine({ title: "Portal", damage: 40 })).toBe("Portal — damage cut to 40%");
  });
});

describe("ScenarioRunner (Phase 5)", () => {
  let bus;
  let timers;
  const setup = async (api) => {
    for (const s of [useEncounterStore, usePlayerStore, useWorldStore, usePhoneStore, useSessionStore]) s.getState().reset();
    useSessionStore.getState().setStatus(SESSION_STATUS.PLAYING);
    bus = createEventBus();
    timers = fakeTimers();
    const runner = new ScenarioRunner({ api, bus, timers });
    await runner.start();
    return runner;
  };

  it("an unsafe answer with a recovery stage continues as a mini-game", async () => {
    const api = fakeApi({
      fetchNextEncounter: vi.fn(async () => ({ encounter: { id: "e1", staging: { trigger: "interact", target: "mail:kiosk" } } })),
      beginEncounter: vi.fn(async (id) => ({ id, title: "Invoice", defence: { type: "D", select: "many", options: [{ id: "open" }], screen: { kind: "email", view: {} } } })),
      respondEncounter: vi.fn(async () => ({ done: false, recovery: { gameId: "ransomware-recovery", prompt: "Contain", params: {} } })),
      submitMiniGameResult: vi.fn(async () => ({ done: true, result: { outcome: "contained", stars: 0, meters: {}, debrief: {} } })),
    });
    await setup(api);
    const focus = vi.fn();
    const unfocus = vi.fn();
    bus.on(EVENTS.SCREEN_FOCUS, focus);
    bus.on(EVENTS.SCREEN_FOCUS_END, unfocus);
    bus.emit(EVENTS.LOCATION_CHANGED, { id: "mail" });
    await flush();
    bus.emit(EVENTS.INTERACT, { id: "mail:kiosk" });
    await flush();
    expect(focus).toHaveBeenCalledWith({ target: "mail:kiosk" });

    bus.emit(EVENTS.ENCOUNTER_RESPOND, { optionIds: ["open"] });
    await flush();
    const s = useEncounterStore.getState();
    expect(s.phase).toBe(P.DEFENCE);
    expect(s.active.defence.type).toBe("M");
    expect(s.active.defence.gameId).toBe("ransomware-recovery");
    expect(unfocus).toHaveBeenCalled();

    bus.emit(EVENTS.MINIGAME_RESULT, { gameId: "ransomware-recovery", score: 800, durationMs: 20000, events: [] });
    await flush();
    expect(api.submitMiniGameResult).toHaveBeenCalledWith("e1", expect.objectContaining({ gameId: "ransomware-recovery" }));
    expect(useEncounterStore.getState().result.outcome).toBe("contained");
  });

  it("a reload resumes a Decision in its recovery game", async () => {
    const api = fakeApi({
      beginEncounter: vi.fn(async (id) => ({ id, defence: { type: "D", options: [], recovery: { gameId: "ransomware-recovery", prompt: "p", params: {} } } })),
    });
    await setup(api);
    bus.emit(EVENTS.LOCATION_CHANGED, { id: "street" });
    await flush();
    bus.emit(EVENTS.INTERACT, { id: "street:usb" });
    await flush();
    expect(useEncounterStore.getState().active.defence.type).toBe("M");
  });

  it("Approve in the Authenticator answers at once; Deny pre-ticks the panel", async () => {
    const push = { id: "e1", staging: { trigger: "phone", app: "authenticator", delaySec: 0, from: "SecureBank app", preview: "Approve?" } };
    const api = fakeApi({
      fetchNextEncounter: vi.fn(async () => ({ encounter: push })),
      beginEncounter: vi.fn(async (id) => ({ id, defence: { type: "D", select: "many", options: [{ id: "deny" }, { id: "approve" }] } })),
    });
    await setup(api);
    bus.emit(EVENTS.LOCATION_CHANGED, { id: "bank" });
    await flush();
    timers.fireAll();
    expect(useWorldStore.getState().toast.text).toMatch(/Sign-in request/);

    bus.emit(EVENTS.ENCOUNTER_BEGIN_REQUEST, { id: "e1", preset: ["approve"], submit: true });
    await flush();
    await flush();
    expect(api.respondEncounter).toHaveBeenCalledWith("e1", { optionIds: ["approve"] });
    expect(useEncounterStore.getState().phase).toBe(P.DEBRIEF);

    bus.emit(EVENTS.ENCOUNTER_CLOSE);
    await flush();
    timers.fireAll();
    bus.emit(EVENTS.ENCOUNTER_BEGIN_REQUEST, { id: "e1", preset: ["deny"] });
    await flush();
    expect(useEncounterStore.getState().phase).toBe(P.DEFENCE);
    expect(useEncounterStore.getState().preset).toEqual(["deny"]);
    expect(api.respondEncounter).toHaveBeenCalledTimes(1);
  });

  it("the upgrades kiosk opens the shop", async () => {
    await setup(fakeApi());
    const open = vi.fn();
    bus.on(EVENTS.SHOP_OPEN, open);
    bus.emit(EVENTS.INTERACT, { id: "bank:upgrades" });
    expect(open).toHaveBeenCalled();
  });
});

describe("final event helpers", async () => {
  const { moveInOrder, secondsUntil, clock, finalNotification, stepActive } = await import("../systems/scenarioRuntime");

  it("moves an alert up or down and ignores moves past the ends", () => {
    expect(moveInOrder(["a", "b", "c"], "c", -1)).toEqual(["a", "c", "b"]);
    expect(moveInOrder(["a", "b", "c"], "a", 1)).toEqual(["b", "a", "c"]);
    expect(moveInOrder(["a", "b", "c"], "a", -1)).toEqual(["a", "b", "c"]);
    expect(moveInOrder(["a", "b", "c"], "x", 1)).toEqual(["a", "b", "c"]);
  });

  it("counts the clock down in whole seconds", () => {
    expect(secondsUntil(10_000, 0)).toBe(10);
    expect(secondsUntil(10_000, 9_001)).toBe(1);
    expect(secondsUntil(10_000, 12_000)).toBe(0);
    expect(clock(245)).toBe("4:05");
    expect(clock(0)).toBe("0:00");
  });

  it("phone alerts never start an encounter on their own", () => {
    const n = finalNotification({ id: "hospital", location: "hospital", label: "Ward screens locked" });
    expect(n.encounterId).toBeUndefined();
    expect(n.text).toContain("Ward screens locked");
  });

  it("a step looks like an ordinary encounter to the panels", () => {
    const a = stepActive({ id: "enc1", cyberSense: false }, { stepId: "bank", location: "bank", title: "Approve?", story: "s", attackType: "mfa", defence: { type: "D" } });
    expect(a).toMatchObject({ id: "enc1", stepId: "bank", final: true, cyberSense: false, defence: { type: "D" } });
  });
});

describe("ScenarioRunner (final event, Phase 7)", () => {
  const alerts = [{ id: "bank", location: "bank", label: "Sign-in requests" }, { id: "hospital", location: "hospital", label: "Ward screens" }];
  const final = { id: "f1", title: "City under attack", cyberSense: true, defence: { type: "F", prompt: "Order", alert: "Many attacks", timerSec: 300, secondsLeft: 300, steps: alerts } };
  const step = (id, type) => ({ stepId: id, location: id, label: id, title: `Step ${id}`, story: "s", attackType: "x", defence: type === "M" ? { type: "M", gameId: "patch-rush", params: {} } : { type: "D", select: "one", options: [{ id: "ok" }] } });
  const armedFinal = { id: "f1", staging: { trigger: "enter", delaySec: 0 } };
  let bus;
  let timers;
  const setup = async (overrides) => {
    for (const s of [useEncounterStore, usePlayerStore, useWorldStore, usePhoneStore, useSessionStore]) s.getState().reset();
    useSessionStore.getState().setStatus(SESSION_STATUS.PLAYING);
    bus = createEventBus();
    timers = fakeTimers();
    const api = fakeApi({ fetchNextEncounter: vi.fn(async () => ({ encounter: armedFinal })), beginEncounter: vi.fn(async () => final), ...overrides });
    const runner = new ScenarioRunner({ api, bus, timers });
    await runner.start();
    bus.emit(EVENTS.LOCATION_CHANGED, { id: "plant" });
    await flush();
    timers.fireAll(); // the enter trigger
    await flush();
    return api;
  };

  it("opens on the order panel with every alert on the phone and a clock", async () => {
    await setup();
    const s = useEncounterStore.getState();
    expect(s.active.defence.type).toBe("F");
    expect(s.final.alerts.map((a) => a.id)).toEqual(["bank", "hospital"]);
    expect(s.final.endsAt).toBeGreaterThan(Date.now() + 290_000);
    const phone = usePhoneStore.getState().notifications.filter((n) => n.finalStep);
    expect(phone).toHaveLength(2);
    expect(phone.every((n) => !n.encounterId)).toBe(true);
  });

  it("sends the order, then each alert with its stepId, and finishes with the verdict", async () => {
    const respondEncounter = vi
      .fn()
      .mockResolvedValueOnce({ done: false, step: step("hospital", "D") })
      .mockResolvedValueOnce({ done: false, step: step("bank", "M") });
    const submitMiniGameResult = vi.fn(async () => ({ done: true, result: { outcome: "blocked", stars: 3, meters: {}, debrief: {}, gameComplete: true } }));
    const api = await setup({ respondEncounter, submitMiniGameResult });

    bus.emit(EVENTS.ENCOUNTER_RESPOND, { order: ["hospital", "bank"] });
    await flush();
    expect(respondEncounter).toHaveBeenLastCalledWith("f1", { order: ["hospital", "bank"] });
    expect(useEncounterStore.getState().active).toMatchObject({ stepId: "hospital", final: true, defence: { type: "D" } });

    bus.emit(EVENTS.ENCOUNTER_RESPOND, { optionIds: ["ok"] });
    await flush();
    expect(respondEncounter).toHaveBeenLastCalledWith("f1", { optionIds: ["ok"], stepId: "hospital" });
    const s = useEncounterStore.getState();
    expect(s.active.stepId).toBe("bank");
    expect(s.final.alerts.find((a) => a.id === "hospital").done).toBe(true);
    expect(usePhoneStore.getState().notifications.find((n) => n.finalStep === "hospital").handled).toBe(true);

    bus.emit(EVENTS.MINIGAME_RESULT, { gameId: "patch-rush", score: 900, durationMs: 30000, events: [] });
    await flush();
    expect(api.submitMiniGameResult).toHaveBeenCalledWith("f1", expect.objectContaining({ stepId: "bank" }));
    expect(useEncounterStore.getState().phase).toBe(P.DEBRIEF);
    expect(useEncounterStore.getState().final).toBeNull();
    expect(timers.pending.size).toBe(0); // the clock was cleared

    const ending = vi.fn();
    bus.on(EVENTS.GAME_ENDING, ending);
    bus.emit(EVENTS.ENCOUNTER_CLOSE);
    expect(ending).toHaveBeenCalled();
    expect(useEncounterStore.getState().ending).toBe(true);
    expect(useSessionStore.getState().status).toBe(SESSION_STATUS.ENCOUNTER); // still frozen under the ending
    bus.emit(EVENTS.ENDING_CLOSE);
    expect(useEncounterStore.getState().ending).toBe(false);
  });

  it("when the clock runs out it closes any mini-game and reports the timeout", async () => {
    const respondEncounter = vi.fn(async () => ({ done: true, result: { outcome: "breach", stars: 0, meters: {}, debrief: {} } }));
    await setup({ respondEncounter });
    const abort = vi.fn();
    bus.on(EVENTS.MINIGAME_ABORT, abort);
    expect([...timers.pending.values()][0].ms).toBeGreaterThan(299_000);
    timers.fireAll();
    await flush();
    expect(abort).toHaveBeenCalled();
    expect(respondEncounter).toHaveBeenCalledWith("f1", { timeout: true });
    expect(useEncounterStore.getState().phase).toBe(P.DEBRIEF);
  });

  it("the city-wide alert can't be put off", async () => {
    await setup();
    bus.emit(EVENTS.ENCOUNTER_DEFER);
    expect(useEncounterStore.getState().phase).toBe(P.DEFENCE);
  });

  it("a reload mid-event resumes the alert in progress", async () => {
    await setup({ beginEncounter: vi.fn(async () => ({ ...final, defence: { ...final.defence, secondsLeft: 120, current: step("bank", "D") } })) });
    const s = useEncounterStore.getState();
    expect(s.active.stepId).toBe("bank");
    expect(s.final.endsAt).toBeLessThan(Date.now() + 121_000);
  });
});
