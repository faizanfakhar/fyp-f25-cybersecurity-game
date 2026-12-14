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
