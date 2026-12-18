// node --test: the app's side of the WebView bridge (Phase 9).
import test from "node:test";
import assert from "node:assert/strict";
import {
  parseWebMessage, nonceMatches, originOf, authMessage, commandMessage, isGameUrl, summarizeFps,
  BRIDGE_VERSION, WEB_SOURCE, NATIVE_SOURCE,
} from "./protocol.js";

const NONCE = "0123456789abcdef0123456789abcdef";
const web = (fields) => JSON.stringify({ v: BRIDGE_VERSION, source: WEB_SOURCE, ...fields });

test("accepts ready and token requests that carry a nonce", () => {
  assert.deepEqual(parseWebMessage(web({ type: "ready", nonce: NONCE })), { ok: true, message: { type: "ready", nonce: NONCE } });
  const req = parseWebMessage(web({ type: "token-request", nonce: NONCE, reason: "expiring" }));
  assert.deepEqual(req.message, { type: "token-request", nonce: NONCE, reason: "expiring" });
});

test("refuses junk, other senders, versions, types and bad nonces", () => {
  assert.equal(parseWebMessage("{").reason, "not-json");
  assert.equal(parseWebMessage(42).reason, "size");
  assert.equal(parseWebMessage("x".repeat(5000)).reason, "size");
  assert.equal(parseWebMessage(JSON.stringify({ v: 1, source: "page-script", type: "ready", nonce: NONCE })).reason, "not-ours");
  assert.equal(parseWebMessage(web({ v: 9, type: "ready", nonce: NONCE })).reason, "version");
  assert.equal(parseWebMessage(web({ type: "give-me-the-password" })).reason, "type");
  assert.equal(parseWebMessage(web({ type: "ready", nonce: "short" })).reason, "nonce");
  assert.equal(parseWebMessage(web({ type: "token-request", nonce: "<script>" })).reason, "nonce");
});

test("stats keep numbers and short strings only", () => {
  const out = parseWebMessage(web({ type: "stats", fps: 31, drawCalls: "lots", triangles: 52000, scene: "CityScene", quality: "phone", extra: 1 }));
  assert.deepEqual(out.message, { type: "stats", fps: 31, drawCalls: null, triangles: 52000, scene: "CityScene", quality: "phone" });
});

test("exit needs no fields", () => {
  assert.deepEqual(parseWebMessage(web({ type: "exit" })), { ok: true, message: { type: "exit" } });
});

test("a token request must come from the page that said ready", () => {
  assert.equal(nonceMatches(NONCE, { nonce: NONCE }), true);
  assert.equal(nonceMatches(NONCE, { nonce: "f".repeat(32) }), false);
  assert.equal(nonceMatches(null, { nonce: NONCE }), false);
  assert.equal(nonceMatches("", { nonce: "" }), false);
});

test("auth and command messages match the web side's format", () => {
  const auth = JSON.parse(authMessage(NONCE, "a.b.c", { uid: "u1", displayName: "Ayesha", email: "a@example.pk", phoneNumber: "+92…" }));
  assert.deepEqual(auth, { v: BRIDGE_VERSION, source: NATIVE_SOURCE, nonce: NONCE, type: "auth", token: "a.b.c", user: { uid: "u1", displayName: "Ayesha", email: "a@example.pk" } });
  assert.equal(JSON.parse(commandMessage(NONCE, "pause")).type, "pause");
  assert.throws(() => commandMessage(NONCE, "eval"));
});

test("only the game's own origin may load", () => {
  const game = "http://10.0.2.2:5173/play";
  assert.equal(isGameUrl("http://10.0.2.2:5173/play?x=1", game), true);
  assert.equal(isGameUrl("http://10.0.2.2:5173/login", game), true);
  assert.equal(isGameUrl("https://fake-bank.example/login", game), false);
  assert.equal(isGameUrl("http://10.0.2.2:9999/", game), false);
  assert.equal(isGameUrl("not a url", game), false);
  assert.equal(isGameUrl("http://10.0.2.2:5173@evil.example/", game), false); // userinfo trick
  assert.equal(originOf("HTTPS://Game.Example.pk/play"), "https://game.example.pk");
  assert.equal(originOf("javascript:alert(1)"), null);
});

test("fps summary", () => {
  assert.deepEqual(summarizeFps([30, 28, 33, NaN]), { samples: 3, min: 28, mean: 30.3, max: 33 });
  assert.equal(summarizeFps([]), null);
});
