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
export const apiRequest = async (path, options = {}) => {
  const token   = await getIdToken();
  const controller = new AbortController();
  const timer   = setTimeout(() => controller.abort(), TIMEOUT_MS);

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
      throw new Error(data.error || `Request failed (${res.status})`);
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

// ─── Admin scenario pipeline ─────────────────────────────────
export const fetchAdminScenarios = (filters = {}) => {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.module) params.set("module", filters.module);
  const suffix = params.toString() ? `?${params.toString()}` : "";
  return apiRequest(`/api/admin/scenarios${suffix}`);
};

export const generateAdminScenarios = (input) =>
  apiRequest("/api/admin/scenarios/generate", {
    method: "POST",
    body: JSON.stringify(input),
  });

export const createAdminScenario = (scenario) =>
  apiRequest("/api/admin/scenarios", {
    method: "POST",
    body: JSON.stringify(scenario),
  });

export const updateAdminScenario = (scenarioId, scenario) =>
  apiRequest(`/api/admin/scenarios/${scenarioId}`, {
    method: "PATCH",
    body: JSON.stringify(scenario),
  });

export const updateAdminScenarioStatus = (scenarioId, status) =>
  apiRequest(`/api/admin/scenarios/${scenarioId}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });

export const deleteAdminScenario = (scenarioId) =>
  apiRequest(`/api/admin/scenarios/${scenarioId}`, { method: "DELETE" });

// ─── Published content + AI assistant ────────────────────────
export const fetchPublishedScenarios = (module) =>
  apiRequest(`/api/scenarios${module ? `?module=${encodeURIComponent(module)}` : ""}`);

export const sendChatMessage = (message, { history = [], context = {} } = {}) =>
  apiRequest("/api/chat", {
    method: "POST",
    body: JSON.stringify({ message, history, context }),
  });

// ─── Player endpoints ────────────────────────────────────────
export const fetchMyProfile = () => apiRequest("/api/me");

// ─── Badges ──────────────────────────────────────────────────
export const fetchBadges = () => apiRequest("/api/badges");

// ─── Mission catalogue ───────────────────────────────────────
export const fetchMissions = () => apiRequest("/api/missions");
export const fetchMission = (missionId) =>
  apiRequest(`/api/missions/${encodeURIComponent(missionId)}`);

// ─── Server-authoritative mission attempts ───────────────────
export const startMissionAttempt = (missionId) =>
  apiRequest("/api/attempts", {
    method: "POST",
    body: JSON.stringify({ missionId }),
  });

export const submitMissionResponse = (attemptId, itemId, optionId, timeMs = 0) =>
  apiRequest(`/api/attempts/${attemptId}/responses`, {
    method: "POST",
    body: JSON.stringify({ itemId, optionId, timeMs }),
  });

export const completeMissionAttempt = (attemptId) =>
  apiRequest(`/api/attempts/${attemptId}/submit`, { method: "POST" });

// ─── CyberCity (Phase 3) ─────────────────────────────────────
const post = (path, body) => apiRequest(path, { method: "POST", body: JSON.stringify(body ?? {}) });
export const fetchWorldState = () => apiRequest("/api/world/state");
export const fetchNextEncounter = (location) => post("/api/director/next", { location });
export const beginEncounter = (id) => post(`/api/encounters/${encodeURIComponent(id)}/begin`);
export const respondEncounter = (id, body) => post(`/api/encounters/${encodeURIComponent(id)}/respond`, body);
export const submitMiniGameResult = (id, result) => post(`/api/encounters/${encodeURIComponent(id)}/minigame`, result);

// ─── Upgrades shop (SecureBank) ──────────────────────────────
export const fetchShop = () => apiRequest("/api/shop");
export const buyUpgrade = (upgradeId) => post("/api/shop/buy", { upgradeId });

// ─── Mission attempt history (profile; retired missions included) ─
export const fetchAttemptHistory = () => apiRequest("/api/attempts/history");

export { API_BASE_URL };
