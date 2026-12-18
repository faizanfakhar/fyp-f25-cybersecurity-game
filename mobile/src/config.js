// ============================================================
// config.js — where the app finds the web game and the API.
//
//   EXPO_PUBLIC_GAME_URL      the hosted game route, e.g. https://cybercity.example.pk/play
//   EXPO_PUBLIC_API_BASE_URL  the Express API, e.g. https://api.cybercity.example.pk
//
// In development, when they are not set, both point at the machine
// running Metro (the Vite dev server on :5173, started with
// `npm run dev -- --host`, and the API on :5001), so the emulator
// and a phone on the same Wi-Fi reach them without editing anything.
// ============================================================

import Constants from "expo-constants";

/** The dev machine's address as Metro reports it ("192.168.1.20:8081" → "192.168.1.20"). */
function devHost() {
  const hostUri = Constants.expoConfig?.hostUri ?? "";
  const host = hostUri.split(":")[0];
  return host || "localhost";
}

const trimSlash = (url) => url.replace(/\/+$/, "");

export const GAME_URL = trimSlash(process.env.EXPO_PUBLIC_GAME_URL || `http://${devHost()}:5173/play`);
export const API_BASE_URL = trimSlash(process.env.EXPO_PUBLIC_API_BASE_URL || `http://${devHost()}:5001`);
