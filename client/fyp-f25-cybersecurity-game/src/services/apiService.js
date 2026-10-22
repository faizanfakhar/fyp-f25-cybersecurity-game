// ============================================================
// apiService.js — Express backend API ka client
// Admin panel ke liye — Firebase ID token ke saath requests bhejta hai
// ============================================================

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

// ─── Player endpoints ────────────────────────────────────────
export const fetchMyProfile = () => apiRequest("/api/me");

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

export { API_BASE_URL };
