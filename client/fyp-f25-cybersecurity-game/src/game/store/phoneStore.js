// ============================================================
// phoneStore.js — the in-game phone: which app is open and the
// notification feed. Attacks will push messages here from
// Phase 3; for now the welcome message shows the badge working.
// ============================================================

import { create } from "zustand";

export const PHONE_APPS = Object.freeze([
  { id: "messages", name: "Messages", icon: "💬" },
  { id: "calls", name: "Calls", icon: "📞" },
  { id: "authenticator", name: "Authenticator", icon: "🔐" },
  { id: "map", name: "Map", icon: "🗺️" },
  { id: "buddy", name: "Cyber Buddy", icon: "🤖" },
]);

const welcome = () => ({
  id: "welcome",
  app: "messages",
  from: "CyberCity Council",
  text: "Welcome to CyberCity! Walk around, visit Home first, and keep an eye on your phone.",
  at: Date.now(),
  read: false,
});

const initialState = () => ({
  open: false,
  app: null, // null = home screen
  notifications: [welcome()],
});

export const usePhoneStore = create((set) => ({
  ...initialState(),

  setOpen: (open) => set(open ? { open: true } : { open: false, app: null }),
  openApp: (app) =>
    set((s) => ({
      app,
      // Opening an app marks its notifications as read.
      notifications: s.notifications.map((n) => (n.app === app ? { ...n, read: true } : n)),
    })),
  closeApp: () => set({ app: null }),
  notify: (n) =>
    set((s) => ({
      notifications: [{ id: `n${Date.now()}${s.notifications.length}`, at: Date.now(), read: false, ...n }, ...s.notifications],
    })),
  reset: () => set(initialState()),
}));

/** Unread count, per app or overall. */
export function unreadCount(notifications, app) {
  return notifications.filter((n) => !n.read && (!app || n.app === app)).length;
}
