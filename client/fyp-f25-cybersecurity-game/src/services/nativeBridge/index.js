// ============================================================
// nativeBridge — the web game's side of the Expo app bridge.
// Only active inside the app's WebView (window.ReactNativeWebView).
//
//  - "ready" handshake with a nonce, then the app posts the
//    Firebase ID token; the page keeps it in memory only.
//  - getNativeIdToken() hands it to apiService and asks the app
//    for a fresh one shortly before it expires (or after a 401).
//  - pause / resume / back from the app reach the game through
//    onNativeCommand(); the page can ask the app to close it.
// See protocol.js for the message formats and validation.
// ============================================================

import { create } from "zustand";
import { makeNonce, parseNativeMessage, tokenNeedsRefresh, webMessage, NATIVE_SOURCE } from "./protocol";

const REFRESH_TIMEOUT_MS = 10000;

/** True inside the Expo app's WebView. */
export const isNativeApp = () => typeof window !== "undefined" && Boolean(window.ReactNativeWebView?.postMessage);

/** status: idle (not in the app) → waiting → ready ⇄ refreshing; signed-out */
export const useNativeAuthStore = create(() => ({ status: "idle", user: null, token: null, expiresAt: 0 }));

let nonce = null;
let started = false;
let waiters = []; // resolve/reject pairs waiting for the next token
const commandListeners = new Set();

export function postToNative(type, fields = {}) {
  if (!isNativeApp()) return false;
  window.ReactNativeWebView.postMessage(webMessage(type, fields));
  return true;
}

function settleWaiters(error, token) {
  const pending = waiters;
  waiters = [];
  for (const w of pending) {
    if (error) w.reject(error);
    else w.resolve(token);
  }
}

function onMessage(event) {
  const parsed = parseNativeMessage(event, { nonce, projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID });
  if (!parsed.ok) {
    // Say so only for messages that claim to be ours: the page also sees
    // unrelated messages (extensions, dev tools).
    const raw = typeof event?.data === "string" ? event.data : "";
    if (raw.includes(NATIVE_SOURCE)) console.warn(`[bridge] ignored a message: ${parsed.reason}`);
    return;
  }
  const { message } = parsed;
  if (message.type === "auth") {
    useNativeAuthStore.setState({ status: "ready", user: message.user, token: message.token, expiresAt: message.expiresAt });
    settleWaiters(null, message.token);
    return;
  }
  if (message.type === "signed-out") {
    useNativeAuthStore.setState({ status: "signed-out", user: null, token: null, expiresAt: 0 });
    settleWaiters(Object.assign(new Error("Signed out in the app."), { status: 401 }));
    return;
  }
  for (const listener of commandListeners) listener(message.type);
}

/** Start listening and say hello to the app. Safe to call more than once. */
export function startNativeBridge() {
  if (started || !isNativeApp()) return started;
  started = true;
  nonce = makeNonce();
  // Android dispatches the app's messages on document, iOS on window.
  window.addEventListener("message", onMessage);
  document.addEventListener("message", onMessage);
  useNativeAuthStore.setState({ status: "waiting" });
  postToNative("ready", { nonce });
  return true;
}

/** Subscribe to "pause" | "resume" | "back" from the app. Returns an unsubscribe. */
export function onNativeCommand(listener) {
  commandListeners.add(listener);
  return () => commandListeners.delete(listener);
}

/**
 * The current ID token, refreshed through the app when it is about to
 * expire (or when forced, after the API answered 401).
 */
export function getNativeIdToken({ forceRefresh = false } = {}) {
  const { token, expiresAt, status } = useNativeAuthStore.getState();
  if (status === "signed-out") return Promise.reject(Object.assign(new Error("Not authenticated."), { status: 401 }));
  if (token && !forceRefresh && !tokenNeedsRefresh(expiresAt, Date.now())) return Promise.resolve(token);

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      waiters = waiters.filter((w) => w.resolve !== done);
      reject(new Error("The app did not send a sign-in token."));
    }, REFRESH_TIMEOUT_MS);
    const done = (t) => {
      clearTimeout(timer);
      resolve(t);
    };
    const fail = (e) => {
      clearTimeout(timer);
      reject(e);
    };
    const first = waiters.length === 0;
    waiters.push({ resolve: done, reject: fail });
    // One request at a time; every caller waits for the same answer.
    if (first) {
      if (status === "ready") useNativeAuthStore.setState({ status: "refreshing" });
      postToNative("token-request", { nonce, reason: forceRefresh ? "rejected" : token ? "expiring" : "missing" });
    }
  });
}
