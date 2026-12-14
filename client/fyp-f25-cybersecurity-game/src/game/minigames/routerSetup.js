// ============================================================
// routerSetup.js — rules for the Router Setup mini-game (#1).
// Pure and tested. The player works through the router's admin
// page; each setting has one secure choice. Harder levels add
// settings, less time and "decoys" that are already fine and
// must be left alone.
//
// Score (0–1000, server pass mark 600):
//   win  (every setting secure before time runs out)
//        600 + up to 200 for few mistakes + up to 200 for time left
//   lose (time ran out)  at most 500, by how many were secured
// ============================================================

export const LEVELS = Object.freeze({
  1: { name: "Easy", timeSec: 120, settings: 4 },
  2: { name: "Normal", timeSec: 90, settings: 6 },
  3: { name: "Hard", timeSec: 60, settings: 8 },
});

/**
 * Settings in the order they are added by level. `secure` is the id of
 * the safe option; `start` the router's factory value. A decoy starts
 * secure: changing it is a mistake.
 */
export const SETTINGS = Object.freeze([
  {
    id: "admin-password", label: "Admin password", start: "default",
    options: [
      { id: "default", text: "admin (factory)" },
      { id: "name", text: "Your name + 123" },
      { id: "long", text: "Long passphrase" },
    ],
    secure: "long",
    why: "The factory admin password is printed on the sticker and listed online.",
  },
  {
    id: "encryption", label: "Wi-Fi security", start: "wep",
    options: [
      { id: "open", text: "None (open)" },
      { id: "wep", text: "WEP" },
      { id: "wpa3", text: "WPA2 / WPA3" },
    ],
    secure: "wpa3",
    why: "WEP can be broken in minutes; open Wi-Fi has no protection.",
  },
  {
    id: "unknown-device", label: "Device: {{device}}", start: "allow",
    options: [
      { id: "allow", text: "Allowed" },
      { id: "block", text: "Block and remove" },
    ],
    secure: "block",
    why: "A device you do not recognise should not be on your network.",
  },
  {
    id: "wps", label: "WPS push-button / PIN", start: "on",
    options: [
      { id: "on", text: "On" },
      { id: "off", text: "Off" },
    ],
    secure: "off",
    why: "The WPS PIN can be guessed, which gives away the Wi-Fi password.",
  },
  {
    id: "wifi-password", label: "Wi-Fi password", start: "sticker",
    options: [
      { id: "sticker", text: "The one on the sticker" },
      { id: "short", text: "12345678" },
      { id: "long", text: "New long password" },
    ],
    secure: "long",
    why: "Anyone who has seen the sticker (guests, the installer) knows it.",
  },
  {
    id: "remote", label: "Remote management", start: "on",
    options: [
      { id: "on", text: "On (from the internet)" },
      { id: "off", text: "Off" },
    ],
    secure: "off",
    why: "It lets anyone on the internet reach your admin page.",
  },
  {
    id: "firewall", label: "Firewall", start: "on", decoy: true,
    options: [
      { id: "on", text: "On" },
      { id: "off", text: "Off" },
    ],
    secure: "on",
    why: "Already on: leave it that way.",
  },
  {
    id: "firmware", label: "Firmware", start: "old",
    options: [
      { id: "old", text: "v1.0.2 (update available)" },
      { id: "new", text: "Update to v1.4.0" },
    ],
    secure: "new",
    why: "Old firmware has known holes that attackers scan for.",
  },
]);

/** @returns {{ level, timeSec, settings }} the round for a level */
export function createRound(level = 2, vars = {}) {
  const L = LEVELS[level] ?? LEVELS[2];
  const fill = (text) => text.replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] ?? "Unknown");
  const settings = SETTINGS.slice(0, L.settings).map((s) => ({ ...s, label: fill(s.label) }));
  return {
    level: LEVELS[level] ? level : 2,
    timeSec: L.timeSec,
    settings,
    values: Object.fromEntries(settings.map((s) => [s.id, s.start])),
    mistakes: 0,
  };
}

/** Choose an option. Picking anything insecure counts as a mistake. */
export function choose(round, settingId, optionId) {
  const setting = round.settings.find((s) => s.id === settingId);
  if (!setting || !setting.options.some((o) => o.id === optionId)) return round;
  if (round.values[settingId] === optionId) return round;
  const mistake = optionId !== setting.secure;
  return {
    ...round,
    values: { ...round.values, [settingId]: optionId },
    mistakes: round.mistakes + (mistake ? 1 : 0),
  };
}

export const secureCount = (round) => round.settings.filter((s) => round.values[s.id] === s.secure).length;
export const isSecured = (round) => secureCount(round) === round.settings.length;

/** Final score. @param {number} timeLeftSec remaining when the round ended */
export function scoreRound(round, timeLeftSec) {
  const total = round.settings.length;
  if (!isSecured(round) || timeLeftSec <= 0) {
    return Math.round((500 * secureCount(round)) / total);
  }
  const accuracy = Math.max(0, 1 - round.mistakes / total);
  const speed = Math.min(1, Math.max(0, timeLeftSec / round.timeSec));
  return Math.round(600 + 200 * accuracy + 200 * speed);
}
