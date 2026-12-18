// ============================================================
// bridge/protocol.js — the app's side of the WebView bridge with
// the web game (Phase 9). Pure functions, tested with node --test.
// client/.../src/services/nativeBridge/protocol.js is the web side:
// change both together.
//
// Web → app (window.ReactNativeWebView.postMessage):
//   ready { nonce }   token-request { nonce, reason }   exit
//   stats { fps, drawCalls, triangles, scene, quality }
// App → web (webview.postMessage):
//   auth { nonce, token, user }   pause / resume / back / signed-out { nonce }
//
// The ID token only ever goes into a postMessage, never into the
// URL, and only after the page has said "ready" with its nonce.
// ============================================================

export const BRIDGE_VERSION = 1;
export const NATIVE_SOURCE = "cybercity-native";
export const WEB_SOURCE = "cybercity-web";
export const WEB_TYPES = Object.freeze(["ready", "token-request", "exit", "stats"]);
export const COMMANDS = Object.freeze(["pause", "resume", "back", "signed-out"]);

const MAX_MESSAGE = 4096;
const NONCE = /^[0-9a-f]{16,64}$/;

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const shortString = (v, max) => (typeof v === "string" && v.length <= max ? v : null);

/**
 * Validate a message from the page (WebView onMessage's nativeEvent.data).
 * @returns {{ ok: true, message: object } | { ok: false, reason: string }}
 */
export function parseWebMessage(raw) {
  if (typeof raw !== "string" || raw.length > MAX_MESSAGE) return { ok: false, reason: "size" };
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return { ok: false, reason: "not-json" };
  }
  if (!isObject(data) || data.source !== WEB_SOURCE) return { ok: false, reason: "not-ours" };
  if (data.v !== BRIDGE_VERSION) return { ok: false, reason: "version" };
  if (!WEB_TYPES.includes(data.type)) return { ok: false, reason: "type" };

  switch (data.type) {
    case "ready":
    case "token-request": {
      if (typeof data.nonce !== "string" || !NONCE.test(data.nonce)) return { ok: false, reason: "nonce" };
      const reason = shortString(data.reason, 20) ?? "";
      return { ok: true, message: { type: data.type, nonce: data.nonce, ...(data.type === "token-request" ? { reason } : {}) } };
    }
    case "stats":
      return {
        ok: true,
        message: {
          type: "stats",
          fps: num(data.fps),
          drawCalls: num(data.drawCalls),
          triangles: num(data.triangles),
          scene: shortString(data.scene, 40),
          quality: shortString(data.quality, 20),
        },
      };
    default:
      return { ok: true, message: { type: data.type } };
  }
}

/**
 * Whether a token request belongs to the page that said "ready": a page
 * that navigated or reloaded has a new nonce and must say ready again.
 */
export function nonceMatches(expected, message) {
  return typeof expected === "string" && expected.length > 0 && message?.nonce === expected;
}

/** The auth message: the Firebase ID token and who it belongs to. */
export function authMessage(nonce, token, user) {
  return JSON.stringify({
    v: BRIDGE_VERSION,
    source: NATIVE_SOURCE,
    nonce,
    type: "auth",
    token,
    user: { uid: user.uid, displayName: user.displayName ?? "", email: user.email ?? "" },
  });
}

/** pause / resume / back / signed-out. */
export function commandMessage(nonce, type) {
  if (!COMMANDS.includes(type)) throw new Error(`Unknown bridge command: ${type}`);
  return JSON.stringify({ v: BRIDGE_VERSION, source: NATIVE_SOURCE, nonce, type });
}

/**
 * Only the game's own origin may load in the WebView; anything else
 * (a link in a scenario's fake page, a redirect) is refused.
 */
export function isGameUrl(url, gameUrl) {
  const origin = originOf(url);
  return origin !== null && origin === originOf(gameUrl);
}

/**
 * "http://10.0.2.2:5173/play?x" → "http://10.0.2.2:5173". Parsed by hand:
 * React Native's URL class does not implement every property.
 */
export function originOf(url) {
  const m = typeof url === "string" ? /^(https?):\/\/([^/?#@\s]+)(?:[/?#]|$)/i.exec(url) : null;
  return m ? `${m[1].toLowerCase()}://${m[2].toLowerCase()}` : null;
}

/** Running fps summary for the device log: min / mean / max of the samples. */
export function summarizeFps(samples) {
  const fps = samples.filter((s) => Number.isFinite(s));
  if (fps.length === 0) return null;
  const sum = fps.reduce((a, b) => a + b, 0);
  return { samples: fps.length, min: Math.min(...fps), mean: Math.round((sum / fps.length) * 10) / 10, max: Math.max(...fps) };
}
