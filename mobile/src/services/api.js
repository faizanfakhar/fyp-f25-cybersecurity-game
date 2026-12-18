// ============================================================
// services/api.js — the Express API, with the signed-in user's
// Firebase ID token. Scores, progress and the leaderboard are read
// from the server: the app never computes or writes them (Phase 9).
// ============================================================

import { auth } from "./firebase";
import { API_BASE_URL } from "../config";

const TIMEOUT_MS = 10000;

export async function apiRequest(path, options = {}) {
  const user = auth.currentUser;
  if (!user) throw new Error("Not signed in.");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${await user.getIdToken()}`,
        "X-Client-Platform": "mobile",
        ...options.headers,
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const error = new Error(data.error || `Request failed (${res.status})`);
      error.status = res.status;
      throw error;
    }
    return data;
  } catch (err) {
    if (err.name === "AbortError") throw new Error("The server took too long to answer.");
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export const fetchLeaderboard = () => apiRequest("/api/leaderboard");
export const fetchWorldState = () => apiRequest("/api/world/state");
export const fetchMe = () => apiRequest("/api/me");
