// ============================================================
// protocol.js — messages between the Expo app and the web game
// running in its WebView (Phase 9). Pure functions, unit tested.
// mobile/src/bridge/protocol.js holds the app's side of this
// protocol: change both together.
//
// Native → web (webview.postMessage):
//   { v, source: "cybercity-native", nonce, type: "auth", token, user }
//   { v, source, nonce, type: "pause" | "resume" | "back" | "signed-out" }
// Web → native (window.ReactNativeWebView.postMessage):
//   { v, source: "cybercity-web", type: "ready", nonce }
//   { v, source, type: "token-request", nonce, reason }
//   { v, source, type: "exit" }       leave the game screen
//   { v, source, type: "stats", fps, drawCalls, triangles, quality }
//
// The token never travels in a URL. The web side accepts native
// messages only when they come from the app itself, not from
// another window or frame: React Native dispatches them with an
// empty origin and no source window, and they must echo the nonce
// the page sent in "ready" (frames cannot read it).
// ============================================================

export const BRIDGE_VERSION = 1;
export const NATIVE_SOURCE = "cybercity-native";
export const WEB_SOURCE = "cybercity-web";
export const NATIVE_TYPES = Object.freeze(["auth", "pause", "resume", "back", "signed-out"]);

/** Refresh this long before the ID token's own expiry. */
export const TOKEN_REFRESH_MARGIN_MS = 60 * 1000;
const MAX_TOKEN_LENGTH = 8192;
const CLOCK_SKEW_MS = 30 * 1000;

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const shortString = (v, max) => (typeof v === "string" && v.length <= max ? v : null);

/** A random nonce for the "ready" handshake. */
export function makeNonce(cryptoImpl = globalThis.crypto) {
  const bytes = new Uint8Array(16);
  cryptoImpl.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function base64UrlDecode(segment) {
  const b64 = segment.replace(/-/g, "+").replace(/_/g, "/");
  const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/**
 * The claims of a Firebase ID token, or null when it is not one.
 * The signature is NOT checked here: the API verifies every token.
 * This only stops obvious junk and tells the page when to refresh.
 */
export function decodeIdToken(token) {
  if (typeof token !== "string" || token.length > MAX_TOKEN_LENGTH) return null;
  const parts = token.split(".");
  if (parts.length !== 3 || parts.some((p) => !/^[A-Za-z0-9_-]+$/.test(p))) return null;
  try {
    const claims = JSON.parse(base64UrlDecode(parts[1]));
    if (!isObject(claims) || typeof claims.sub !== "string" || !Number.isFinite(claims.exp)) return null;
    return claims;
  } catch {
    return null;
  }
}

/** True when the token should be refreshed before its next use. */
export function tokenNeedsRefresh(expiresAtMs, nowMs, margin = TOKEN_REFRESH_MARGIN_MS) {
  return !Number.isFinite(expiresAtMs) || expiresAtMs - margin <= nowMs;
}

/**
 * Validate a message event that claims to come from the Expo app.
 * @param {{ data: unknown, origin?: string, source?: unknown }} event
 * @param {{ nonce: string, now?: number, projectId?: string }} expected
 * @returns {{ ok: true, message: object } | { ok: false, reason: string }}
 */
export function parseNativeMessage(event, { nonce, now = Date.now(), projectId } = {}) {
  if (!event) return { ok: false, reason: "no-event" };
  // Messages from other windows or frames carry their origin and window.
  if (event.origin || event.source) return { ok: false, reason: "not-native" };
  let data = event.data;
  if (typeof data === "string") {
    if (data.length > MAX_TOKEN_LENGTH + 2048) return { ok: false, reason: "too-long" };
    try {
      data = JSON.parse(data);
    } catch {
      return { ok: false, reason: "not-json" };
    }
  }
  if (!isObject(data) || data.source !== NATIVE_SOURCE) return { ok: false, reason: "not-ours" };
  if (data.v !== BRIDGE_VERSION) return { ok: false, reason: "version" };
  if (!nonce || data.nonce !== nonce) return { ok: false, reason: "nonce" };
  if (!NATIVE_TYPES.includes(data.type)) return { ok: false, reason: "type" };

  if (data.type !== "auth") return { ok: true, message: { type: data.type } };

  const claims = decodeIdToken(data.token);
  if (!claims) return { ok: false, reason: "token" };
  const user = isObject(data.user) ? data.user : {};
  const uid = shortString(user.uid, 128);
  if (!uid || uid !== claims.sub) return { ok: false, reason: "uid" };
  if (claims.exp * 1000 <= now - CLOCK_SKEW_MS) return { ok: false, reason: "expired" };
  if (projectId && (claims.aud !== projectId || claims.iss !== `https://securetoken.google.com/${projectId}`)) {
    return { ok: false, reason: "project" };
  }
  return {
    ok: true,
    message: {
      type: "auth",
      token: data.token,
      expiresAt: claims.exp * 1000,
      user: {
        uid,
        displayName: shortString(user.displayName, 80) ?? "",
        email: shortString(user.email, 254) ?? "",
      },
    },
  };
}

/** A web → native message, as the string ReactNativeWebView.postMessage takes. */
export function webMessage(type, fields = {}) {
  return JSON.stringify({ v: BRIDGE_VERSION, source: WEB_SOURCE, type, ...fields });
}
