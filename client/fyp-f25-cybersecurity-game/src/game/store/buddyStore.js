// ============================================================
// buddyStore.js — Cyber Buddy chat on the phone (Phase 8).
// Messages live for the session; the server keeps the logs. Only the
// question, the last few turns and the location id are sent: the
// server works out what attack is nearby and never shares answers.
// ============================================================

import { create } from "zustand";
import { askCyberBuddy } from "../../services/apiService";

export const LOCATIONS = ["home", "street", "mail", "bank", "office", "hospital", "plant"];
export const HISTORY_TURNS = 6;
export const MAX_QUESTION = 500;

export const SUGGESTED = [
  "How do I spot a phishing email?",
  "Is it safe to scan a QR code to pay?",
  "What should I do if I clicked a bad link?",
  "Why shouldn't I share an OTP?",
];

/** The last few turns, in the shape /api/chat expects. */
export function historyFor(messages, turns = HISTORY_TURNS) {
  return messages
    .filter((m) => (m.role === "user" || m.role === "assistant") && !m.error)
    .slice(-turns)
    .map((m) => ({ role: m.role, content: m.text.slice(0, 1000) }));
}

/** Only real location ids leave the browser. */
export const locationFor = (location) => (LOCATIONS.includes(location) ? location : undefined);

let nextId = 1;

export const useBuddyStore = create((set, get) => ({
  messages: [],
  pending: false,

  async ask(text, location, api = askCyberBuddy) {
    const question = text.trim().slice(0, MAX_QUESTION);
    if (!question || get().pending) return;
    const history = historyFor(get().messages);
    set((s) => ({ pending: true, messages: [...s.messages, { id: nextId++, role: "user", text: question }] }));
    try {
      const out = await api(question, { history, location: locationFor(location) });
      set((s) => ({
        messages: [...s.messages, { id: nextId++, role: "assistant", text: out.reply, ai: Boolean(out.aiGenerated) }],
      }));
    } catch (error) {
      set((s) => ({
        messages: [
          ...s.messages,
          { id: nextId++, role: "assistant", error: true, text: error.status === 429 ? error.message : "Cyber Buddy couldn't answer just now. Try again in a moment." },
        ],
      }));
    } finally {
      set({ pending: false });
    }
  },

  clear: () => set({ messages: [], pending: false }),
}));
