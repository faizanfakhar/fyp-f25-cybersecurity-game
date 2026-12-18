// ============================================================
// apiService.js — Express backend API ka client
// Admin panel ke liye — Firebase ID token ke saath requests bhejta hai
// ============================================================

import { signOut } from "firebase/auth";
import { auth } from "./firebase";
import { isNativeApp, getNativeIdToken } from "./nativeBridge";

// Server ka address .env se aata hai (VITE_API_BASE_URL)
const CONFIGURED_API = import.meta.env.VITE_API_BASE_URL || "http://localhost:5001";

/**
 * Dev only: when the page is opened from another device (the Android
 * emulator at 10.0.2.2, a phone on the LAN), "localhost" in the API URL
 * would point at that device. Use the host the page came from instead.
 */
export const resolveApiBase = (configured, pageHost, dev) => {
  if (!dev || !pageHost) return configured;
  try {
    const url = new URL(configured);
    const local = ["localhost", "127.0.0.1"];
    if (!local.includes(url.hostname) || local.includes(pageHost)) return configured;
    url.hostname = pageHost;
    return url.toString().replace(/\/$/, "");
  } catch {
    return configured;
  }
};

const API_BASE_URL = resolveApiBase(
  CONFIGURED_API,
  typeof window !== "undefined" ? window.location.hostname : "",
  import.meta.env.DEV,
);

// Request kitni der tak wait karegi (ms)
const TIMEOUT_MS = 10000;

// ─── Current user ka ID token lo ─────────────────────────────
// In the Expo app the token comes from the native bridge (never the URL).
const getIdToken = async ({ forceRefresh = false } = {}) => {
  if (isNativeApp()) return getNativeIdToken({ forceRefresh });
  const user = auth.currentUser;
  if (!user) throw new Error("Not authenticated.");
  return user.getIdToken(forceRefresh);
};

const send = async (path, options, timeoutMs, token) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        // Lets the admin analytics split play by platform.
        ...(isNativeApp() ? { "X-Client-Platform": "mobile" } : {}),
        ...options.headers,
      },
    });
    const data = await res.json().catch(() => ({}));
    return { res, data };
  } finally {
    clearTimeout(timer);
  }
};

// ─── Generic API request ─────────────────────────────────────
// Bearer token ke saath request bhejta hai, error par throw karta hai
/** The API could not be reached at all (down, offline or timed out). */
export const API_UNREACHABLE = "api_unreachable";
export const isApiUnreachable = (err) => err?.code === API_UNREACHABLE;

const unreachable = (cause) =>
  Object.assign(new Error("The CyberCity server could not be reached. Check your connection, or try again in a minute."), {
    code: API_UNREACHABLE,
    cause,
  });

/** send() with network failures and timeouts turned into one recognisable error. */
const sendOrUnreachable = async (...args) => {
  try {
    return await send(...args);
  } catch (err) {
    throw unreachable(err);
  }
};

export const apiRequest = async (path, { timeoutMs = TIMEOUT_MS, ...options } = {}) => {
  let { res, data } = await sendOrUnreachable(path, options, timeoutMs, await getIdToken());
  // An expired or revoked token: get a fresh one once and try again.
  if (res.status === 401) {
    ({ res, data } = await sendOrUnreachable(path, options, timeoutMs, await getIdToken({ forceRefresh: true })));
  }
  // A proxy or host answering for a stopped API.
  if ([502, 503, 504].includes(res.status)) throw unreachable(new Error(`HTTP ${res.status}`));

  if (res.status === 403 && data.code === "account_suspended") {
    // Remember why, so the login screen can explain the sign-out.
    sessionStorage.setItem("authNotice", data.error);
    await signOut(auth);
  }
  if (!res.ok) {
    const error = new Error(data.error || `Request failed (${res.status})`);
    error.status = res.status;
    if (data.details) error.details = data.details;
    throw error;
  }
  return data;
};

// ─── Admin endpoints ─────────────────────────────────────────
export const fetchAdminUsers = () => apiRequest("/api/admin/users");
export const fetchAdminStats = () => apiRequest("/api/admin/stats");
export const setAdminUserActive = (uid, active, reason) =>
  apiRequest(`/api/admin/users/${encodeURIComponent(uid)}/status`, {
    method: "PATCH",
    body: JSON.stringify({ active, ...(reason ? { reason } : {}) }),
  });
export const deleteAdminUser = (uid) =>
  apiRequest(`/api/admin/users/${encodeURIComponent(uid)}`, { method: "DELETE" });
export const fetchAdminAudit = () => apiRequest("/api/admin/audit");

// ─── Admin: analytics (Phase 9) ─────────────────────────────
/** @param {{ from?: string, to?: string, group?: string }} filters dates as YYYY-MM-DD */
export const fetchAdminAnalytics = (filters = {}) => {
  const params = new URLSearchParams();
  for (const key of ["from", "to", "group"]) if (filters[key]) params.set(key, filters[key]);
  const suffix = params.toString() ? `?${params.toString()}` : "";
  return apiRequest(`/api/admin/analytics${suffix}`, { timeoutMs: 30000 });
};

// ─── Admin: AI variant pool (Phase 8) ───────────────────────
const poolPath = (id) => `/api/admin/scenarios/pool/${encodeURIComponent(id)}`;
export const fetchPoolScenarios = () => apiRequest("/api/admin/scenarios");
export const fetchPool = (filters = {}) => {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.scenarioId) params.set("scenarioId", filters.scenarioId);
  const suffix = params.toString() ? `?${params.toString()}` : "";
  return apiRequest(`/api/admin/scenarios/pool${suffix}`);
};
// The AI service may back off on rate limits and retry once: allow time.
export const generatePoolVariants = (input) =>
  apiRequest("/api/admin/scenarios/generate", { method: "POST", body: JSON.stringify(input), timeoutMs: 100000 });
export const editPoolVariant = (id, vars) =>
  apiRequest(poolPath(id), { method: "PATCH", body: JSON.stringify({ vars }) });
export const approvePoolVariant = (id) => apiRequest(`${poolPath(id)}/approve`, { method: "POST", body: "{}" });
export const rejectPoolVariant = (id, reason) =>
  apiRequest(`${poolPath(id)}/reject`, { method: "POST", body: JSON.stringify(reason ? { reason } : {}) });

// ─── Published content + AI assistant ────────────────────────
export const fetchPublishedScenarios = (module) =>
  apiRequest(`/api/scenarios${module ? `?module=${encodeURIComponent(module)}` : ""}`);

// Cyber Buddy: the server works out the safe context from `location`.
export const askCyberBuddy = (message, { history = [], location } = {}) =>
  apiRequest("/api/chat", {
    method: "POST",
    body: JSON.stringify({ message, history, ...(location ? { location } : {}) }),
  });

// ─── Player endpoints ────────────────────────────────────────
export const fetchMyProfile = () => apiRequest("/api/me");

// ─── Badges ──────────────────────────────────────────────────
export const fetchBadges = () => apiRequest("/api/badges");

// The old mission catalogue and attempt endpoints (MissionRunner) are
// retired; only their history is still read, on the Profile.

// ─── CyberCity (Phase 3) ─────────────────────────────────────
const post = (path, body) => apiRequest(path, { method: "POST", body: JSON.stringify(body ?? {}) });
export const fetchWorldState = () => apiRequest("/api/world/state");
export const fetchNextEncounter = (location) => post("/api/director/next", { location });
export const fetchDebriefTip = (encounterId) => apiRequest(`/api/encounters/${encodeURIComponent(encounterId)}/tip`);
export const beginEncounter = (id) => post(`/api/encounters/${encodeURIComponent(id)}/begin`);
export const respondEncounter = (id, body) => post(`/api/encounters/${encodeURIComponent(id)}/respond`, body);
export const submitMiniGameResult = (id, result) => post(`/api/encounters/${encodeURIComponent(id)}/minigame`, result);
// Phase 7: the end of the story
export const fetchResults = () => apiRequest("/api/world/results");
export const startNewGamePlus = () => post("/api/world/new-game-plus");

// ─── Upgrades shop (SecureBank) ──────────────────────────────
export const fetchShop = () => apiRequest("/api/shop");
export const buyUpgrade = (upgradeId) => post("/api/shop/buy", { upgradeId });

// ─── Mission attempt history (profile; retired missions included) ─
export const fetchAttemptHistory = () => apiRequest("/api/attempts/history");

// ─── Leaderboard (public fields only) ───────────────────────
export const fetchLeaderboard = () => apiRequest("/api/leaderboard");

export { API_BASE_URL };

// ─── Settings on the profile (Phase 10) ─────────────────────
export const fetchMySettings = () => apiRequest("/api/me/settings");
export const saveMySettings = (settings) => apiRequest("/api/me/settings", { method: "PUT", body: JSON.stringify(settings) });

// ─── Awareness study (Phase 10) ─────────────────────────────
export const fetchStudyStatus = () => apiRequest("/api/study");
export const sendStudyConsent = (agree) => apiRequest("/api/study/consent", { method: "POST", body: JSON.stringify({ agree }) });
export const withdrawFromStudy = () => apiRequest("/api/study/withdraw", { method: "POST", body: "{}" });
export const fetchStudyQuiz = (phase) => apiRequest(`/api/study/quiz/${phase}`);
export const submitStudyQuiz = (phase, answers, durationMs) =>
  apiRequest(`/api/study/quiz/${phase}`, { method: "POST", body: JSON.stringify({ answers, durationMs }) });

// ─── Admin: study results ───────────────────────────────────
export const fetchStudySummary = () => apiRequest("/api/admin/study/summary");
/** The anonymised CSV as text (the browser saves it as a file). */
export const fetchStudyCsv = async () => {
  const token = await getIdToken();
  let res;
  try {
    res = await fetch(`${API_BASE_URL}/api/admin/study/export.csv`, { headers: { Authorization: `Bearer ${token}` } });
  } catch (err) {
    throw unreachable(err);
  }
  if (!res.ok) throw Object.assign(new Error(`Export failed (${res.status})`), { status: res.status });
  return res.text();
};

/** GET /api/health without a token: is the API up? */
export const checkApiHealth = async (timeoutMs = 5000) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE_URL}/api/health`, { signal: controller.signal });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
};
