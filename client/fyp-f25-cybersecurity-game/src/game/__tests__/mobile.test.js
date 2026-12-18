// Phase 9: the Expo app bridge, touch controls maths and the phone preset.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  parseNativeMessage,
  decodeIdToken,
  tokenNeedsRefresh,
  webMessage,
  makeNonce,
  BRIDGE_VERSION,
  NATIVE_SOURCE,
  WEB_SOURCE,
} from "../../services/nativeBridge/protocol";
import { joystickAxis, knobOffset, DEAD_ZONE, RUN_AT, setStick, readStick, addTouchLook, consumeTouchLook, resetTouchInput, TOUCH_LOOK_GAIN } from "../player/touchInput";
import { stickVelocity, moveVelocity, WALK_SPEED, RUN_SPEED } from "../player/movement";
import { wantsTouchUi } from "../engine/device";
import { detectQuality, resolveQuality, cappedTextureSize, QUALITY_PRESETS } from "../engine/quality";
import { backAction } from "../systems/nativeApp";
import { SESSION_STATUS } from "../store/sessionStore";
import { resolveApiBase } from "../../services/apiService";

const PROJECT = import.meta.env.VITE_FIREBASE_PROJECT_ID || undefined;
const NOW = Date.parse("2026-12-18T10:00:00Z");
const b64url = (obj) => btoa(JSON.stringify(obj)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
/** A token shaped like a Firebase ID token (the signature is not checked on the page). */
const idToken = (claims) => `${b64url({ alg: "RS256", kid: "k" })}.${b64url(claims)}.c2lnbmF0dXJl`;
const claims = (over = {}) => ({
  sub: "uid-1",
  exp: Math.floor(NOW / 1000) + 3600,
  aud: "proj",
  iss: "https://securetoken.google.com/proj",
  ...over,
});
const authMsg = (over = {}, user = { uid: "uid-1", displayName: "Ayesha", email: "a@example.pk" }) =>
  JSON.stringify({ v: BRIDGE_VERSION, source: NATIVE_SOURCE, nonce: "n1", type: "auth", token: idToken(claims()), user, ...over });
const fromApp = (data) => ({ data, origin: "", source: null });

describe("bridge message validation (web side)", () => {
  const expect_ = { nonce: "n1", now: NOW, projectId: "proj" };

  it("accepts a well-formed auth message from the app", () => {
    const out = parseNativeMessage(fromApp(authMsg()), expect_);
    expect(out.ok).toBe(true);
    expect(out.message.user).toEqual({ uid: "uid-1", displayName: "Ayesha", email: "a@example.pk" });
    expect(out.message.expiresAt).toBe(claims().exp * 1000);
  });

  it("refuses messages from another window or frame", () => {
    expect(parseNativeMessage({ data: authMsg(), origin: "https://evil.example", source: null }, expect_).reason).toBe("not-native");
    expect(parseNativeMessage({ data: authMsg(), origin: "", source: {} }, expect_).reason).toBe("not-native");
  });

  it("needs the nonce from the ready handshake", () => {
    expect(parseNativeMessage(fromApp(authMsg({ nonce: "guess" })), expect_).reason).toBe("nonce");
    expect(parseNativeMessage(fromApp(authMsg()), { ...expect_, nonce: null }).reason).toBe("nonce");
  });

  it("refuses junk, other senders, versions and types", () => {
    expect(parseNativeMessage(fromApp("not json"), expect_).reason).toBe("not-json");
    expect(parseNativeMessage(fromApp(JSON.stringify({ source: "someone" })), expect_).reason).toBe("not-ours");
    expect(parseNativeMessage(fromApp(authMsg({ v: 2 })), expect_).reason).toBe("version");
    expect(parseNativeMessage(fromApp(authMsg({ type: "eval" })), expect_).reason).toBe("type");
    expect(parseNativeMessage(fromApp("x".repeat(20000)), expect_).reason).toBe("too-long");
    expect(parseNativeMessage(null, expect_).ok).toBe(false);
  });

  it("checks the token's shape, owner, expiry and project", () => {
    expect(parseNativeMessage(fromApp(authMsg({ token: "abc" })), expect_).reason).toBe("token");
    expect(parseNativeMessage(fromApp(authMsg({ token: "a.b" })), expect_).reason).toBe("token");
    expect(parseNativeMessage(fromApp(authMsg({}, { uid: "someone-else" })), expect_).reason).toBe("uid");
    const expired = idToken(claims({ exp: Math.floor(NOW / 1000) - 120 }));
    expect(parseNativeMessage(fromApp(authMsg({ token: expired })), expect_).reason).toBe("expired");
    const other = idToken(claims({ aud: "other", iss: "https://securetoken.google.com/other" }));
    expect(parseNativeMessage(fromApp(authMsg({ token: other })), expect_).reason).toBe("project");
    // Without a configured project id the project is not checked.
    expect(parseNativeMessage(fromApp(authMsg({ token: other })), { nonce: "n1", now: NOW }).ok).toBe(true);
  });

  it("trims what it keeps of the user to plain short strings", () => {
    const out = parseNativeMessage(fromApp(authMsg({}, { uid: "uid-1", displayName: { evil: 1 }, email: "x".repeat(300) })), expect_);
    expect(out.message.user).toEqual({ uid: "uid-1", displayName: "", email: "" });
  });

  it("passes the app's commands through as types only", () => {
    for (const type of ["pause", "resume", "back", "signed-out"]) {
      const data = { v: BRIDGE_VERSION, source: NATIVE_SOURCE, nonce: "n1", type, extra: "ignored" };
      expect(parseNativeMessage(fromApp(data), expect_)).toEqual({ ok: true, message: { type } });
    }
  });

  it("decodes ID tokens and knows when to refresh them", () => {
    expect(decodeIdToken(idToken(claims())).sub).toBe("uid-1");
    expect(decodeIdToken(idToken({ exp: 1 }))).toBeNull(); // no subject
    expect(decodeIdToken(`${"a".repeat(9000)}.b.c`)).toBeNull();
    expect(tokenNeedsRefresh(NOW + 10 * 60 * 1000, NOW)).toBe(false);
    expect(tokenNeedsRefresh(NOW + 30 * 1000, NOW)).toBe(true); // inside the 60 s margin
    expect(tokenNeedsRefresh(undefined, NOW)).toBe(true);
  });

  it("builds web → app messages and nonces", () => {
    expect(JSON.parse(webMessage("ready", { nonce: "n" }))).toEqual({ v: BRIDGE_VERSION, source: WEB_SOURCE, type: "ready", nonce: "n" });
    const fake = { getRandomValues: (a) => a.fill(171) };
    expect(makeNonce(fake)).toBe("ab".repeat(16));
    expect(makeNonce()).toMatch(/^[0-9a-f]{32}$/);
  });
});

describe("the bridge at runtime (token handoff and refresh)", () => {
  let posted;
  let listeners;
  let bridge;

  beforeEach(async () => {
    vi.resetModules();
    posted = [];
    listeners = [];
    // Android delivers the app's messages on document (iOS on window).
    vi.stubGlobal("window", { addEventListener: () => {}, ReactNativeWebView: { postMessage: (s) => posted.push(JSON.parse(s)) } });
    vi.stubGlobal("document", { addEventListener: (type, fn) => type === "message" && listeners.push(fn) });
    bridge = await import("../../services/nativeBridge");
  });
  afterEach(() => vi.unstubAllGlobals());

  const deliver = (data) => listeners.forEach((fn) => fn({ data: JSON.stringify(data), origin: "", source: null }));
  const auth = (exp) => ({
    v: BRIDGE_VERSION,
    source: NATIVE_SOURCE,
    nonce: posted[0].nonce,
    type: "auth",
    // The page checks the project when VITE_FIREBASE_PROJECT_ID is set.
    token: idToken(claims({ exp, aud: PROJECT, iss: PROJECT && `https://securetoken.google.com/${PROJECT}` })),
    user: { uid: "uid-1" },
  });

  it("says ready with a nonce, then signs in from the app's token", async () => {
    expect(bridge.isNativeApp()).toBe(true);
    bridge.startNativeBridge();
    expect(posted[0].type).toBe("ready");
    expect(bridge.useNativeAuthStore.getState().status).toBe("waiting");
    deliver(auth(Math.floor(Date.now() / 1000) + 3600));
    expect(bridge.useNativeAuthStore.getState().status).toBe("ready");
    expect(bridge.useNativeAuthStore.getState().user.uid).toBe("uid-1");
    await expect(bridge.getNativeIdToken()).resolves.toMatch(/\./);
    expect(posted).toHaveLength(1); // a fresh token needs no request
  });

  it("asks the app for a new token when it is about to expire, once for all callers", async () => {
    bridge.startNativeBridge();
    deliver(auth(Math.floor(Date.now() / 1000) + 30)); // inside the refresh margin
    const a = bridge.getNativeIdToken();
    const b = bridge.getNativeIdToken();
    expect(posted.filter((m) => m.type === "token-request")).toHaveLength(1);
    expect(posted[1]).toMatchObject({ type: "token-request", nonce: posted[0].nonce, reason: "expiring" });
    const fresh = auth(Math.floor(Date.now() / 1000) + 3600);
    deliver(fresh);
    await expect(a).resolves.toBe(fresh.token);
    await expect(b).resolves.toBe(fresh.token);
  });

  it("forced refresh after a 401, and sign-out rejects the waiters", async () => {
    bridge.startNativeBridge();
    deliver(auth(Math.floor(Date.now() / 1000) + 3600));
    const p = bridge.getNativeIdToken({ forceRefresh: true });
    expect(posted.at(-1).reason).toBe("rejected");
    deliver({ v: BRIDGE_VERSION, source: NATIVE_SOURCE, nonce: posted[0].nonce, type: "signed-out" });
    await expect(p).rejects.toMatchObject({ status: 401 });
    expect(bridge.useNativeAuthStore.getState().status).toBe("signed-out");
  });

  it("ignores a forged message without the nonce and forwards app commands", () => {
    const seen = [];
    bridge.onNativeCommand((c) => seen.push(c));
    bridge.startNativeBridge();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    deliver({ ...auth(Math.floor(Date.now() / 1000) + 3600), nonce: "forged" });
    expect(bridge.useNativeAuthStore.getState().status).toBe("waiting");
    expect(warn).toHaveBeenCalled();
    deliver({ v: BRIDGE_VERSION, source: NATIVE_SOURCE, nonce: posted[0].nonce, type: "pause" });
    expect(seen).toEqual(["pause"]);
    warn.mockRestore();
  });
});

describe("touch controls", () => {
  beforeEach(() => resetTouchInput());

  it("joystick: dead zone, rescaled push, clamped to the base, up is forward", () => {
    expect(joystickAxis(0, 0, 50).magnitude).toBe(0);
    expect(joystickAxis(DEAD_ZONE * 50 - 1, 0, 50).magnitude).toBe(0);
    const up = joystickAxis(0, -50, 50);
    expect(up.magnitude).toBeCloseTo(1);
    expect(up.y).toBeCloseTo(1);
    expect(joystickAxis(0, -500, 50).magnitude).toBeCloseTo(1); // past the rim
    const half = joystickAxis(25, 0, 50);
    expect(half.x).toBeGreaterThan(0);
    expect(half.magnitude).toBeCloseTo((0.5 - DEAD_ZONE) / (1 - DEAD_ZONE));
    expect(joystickAxis(10, 10, 0).magnitude).toBe(0);
  });

  it("the knob stays inside the base", () => {
    expect(knobOffset(10, 0, 50)).toEqual({ x: 10, y: 0 });
    const k = knobOffset(300, 400, 50);
    expect(Math.hypot(k.x, k.y)).toBeCloseTo(50);
  });

  it("stick → velocity: walk grows with the push, runs past RUN_AT, follows the camera", () => {
    const fwd = stickVelocity({ x: 0, y: 1, magnitude: 1 }, 0);
    expect(fwd.z).toBeCloseTo(-RUN_SPEED); // yaw 0 looks down -Z
    const walk = stickVelocity({ x: 0, y: 0.5, magnitude: 0.5 }, 0);
    expect(Math.hypot(walk.x, walk.z)).toBeCloseTo(WALK_SPEED * (0.5 / RUN_AT));
    // Same direction as the keyboard's W+D at any yaw.
    const keys = moveVelocity({ forward: true, right: true }, 1.2, false);
    const stick = stickVelocity({ x: Math.SQRT1_2, y: Math.SQRT1_2, magnitude: 0.8 }, 1.2);
    expect(Math.atan2(stick.x, stick.z)).toBeCloseTo(Math.atan2(keys.x, keys.z));
    expect(stickVelocity({ x: 0, y: 0, magnitude: 0 }, 0)).toEqual({ x: 0, z: 0 });
    expect(stickVelocity(null, 0)).toEqual({ x: 0, z: 0 });
  });

  it("shared state: the stick reports run, look drags are amplified and consumed once", () => {
    setStick({ x: 0, y: 1, magnitude: 0.9 });
    expect(readStick().run).toBe(true);
    addTouchLook(10, -4);
    expect(consumeTouchLook()).toEqual({ dx: 10 * TOUCH_LOOK_GAIN, dy: -4 * TOUCH_LOOK_GAIN });
    expect(consumeTouchLook()).toEqual({ dx: 0, dy: 0 });
  });

  it("touch UI: always in the app; on the web only for touch-only devices", () => {
    expect(wantsTouchUi({ nativeApp: true })).toBe(true);
    expect(wantsTouchUi({ coarse: true, anyFine: false, touchPoints: 5 })).toBe(true);
    expect(wantsTouchUi({ coarse: true, anyFine: true, touchPoints: 10 })).toBe(false); // touch laptop with a trackpad
    expect(wantsTouchUi({ coarse: false, touchPoints: 0 })).toBe(false);
    expect(wantsTouchUi()).toBe(false);
  });
});

describe("phone quality preset", () => {
  it("is picked in the app and on phone-sized touch screens, low on tablets", () => {
    expect(detectQuality({ nativeApp: true, deviceMemory: 16, cores: 16 })).toBe("phone");
    expect(detectQuality({ isTouch: true, shortSide: 412 })).toBe("phone");
    expect(detectQuality({ isTouch: true, shortSide: 820 })).toBe("low");
    expect(detectQuality({ isTouch: true })).toBe("low");
  });

  it("caps the pixel ratio at 1.5 with shadows off, fewer NPCs and a short draw distance", () => {
    const q = resolveQuality("auto", { nativeApp: true, devicePixelRatio: 2.75 });
    expect(q.id).toBe("phone");
    expect(q.pixelRatio).toBe(1.5);
    expect(q.shadows).toBe(false);
    expect(q.npcCount).toBeLessThan(QUALITY_PRESETS.low.npcCount);
    expect(q.drawDistance).toBeLessThan(QUALITY_PRESETS.low.drawDistance);
    expect(q.maxTextureSize).toBe(256);
  });

  it("halves textures until they fit the cap, keeping the aspect ratio", () => {
    expect(cappedTextureSize(512, 512, 256)).toEqual({ width: 256, height: 256 });
    expect(cappedTextureSize(1024, 256, 256)).toEqual({ width: 256, height: 64 });
    expect(cappedTextureSize(256, 256, 256)).toBeNull();
    expect(cappedTextureSize(512, 512, null)).toBeNull();
    expect(cappedTextureSize(0, 512, 256)).toBeNull();
  });
});

describe("app integration", () => {
  it("Android back: phone closes, play pauses, menus leave, encounters stay", () => {
    expect(backAction(SESSION_STATUS.PHONE)).toBe("close-phone");
    expect(backAction(SESSION_STATUS.PLAYING)).toBe("pause");
    expect(backAction(SESSION_STATUS.PAUSED)).toBe("exit");
    expect(backAction(SESSION_STATUS.READY)).toBe("exit");
    expect(backAction(SESSION_STATUS.ENCOUNTER)).toBe("none");
    expect(backAction(SESSION_STATUS.CUTSCENE)).toBe("none");
  });

  it("dev API host follows the page when opened from the emulator or a phone", () => {
    expect(resolveApiBase("http://localhost:5001", "10.0.2.2", true)).toBe("http://10.0.2.2:5001");
    expect(resolveApiBase("http://localhost:5001", "192.168.1.20", true)).toBe("http://192.168.1.20:5001");
    expect(resolveApiBase("http://localhost:5001", "localhost", true)).toBe("http://localhost:5001");
    expect(resolveApiBase("http://localhost:5001", "10.0.2.2", false)).toBe("http://localhost:5001"); // production: as configured
    expect(resolveApiBase("https://api.example.pk", "10.0.2.2", true)).toBe("https://api.example.pk");
  });
});
