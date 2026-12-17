// ============================================================
// apiService.js — Express backend API ka client
// Admin panel ke liye — Firebase ID token ke saath requests bhejta hai
// ============================================================

import { signOut } from "firebase/auth";
import { auth } from "./firebase";

// Server ka address .env se aata hai (VITE_API_BASE_URL)
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:5001";

// Request kitni der tak wait karegi (ms)
const TIMEOUT_MS = 10000;

// ─── Current user ka ID token lo ─────────────────────────────
const getIdToken = async () => {
  const user = auth.currentUser;
  if (!user) throw new Error("Not authenticated.");
  return user.getIdToken();
};

// ─── Generic API request ─────────────────────────────────────
// Bearer token ke saath request bhejta hai, error par throw karta hai
export const apiRequest = async (path, { timeoutMs = TIMEOUT_MS, ...options } = {}) => {
  const token   = await getIdToken();
  const controller = new AbortController();
  const timer   = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        ...options.headers,
      },
    });

    const data = await res.json().catch(() => ({}));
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
  } finally {
    clearTimeout(timer);
  }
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
