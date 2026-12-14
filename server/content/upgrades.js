// ============================================================
// content/upgrades.js — the upgrades shop at SecureBank's counter
// (GAME_PLAN §4). Bought with Bank Balance on the server. What each
// upgrade does to a scenario is written on the scenario itself
// (consequences.upgrades: failureScale + a debrief note); this file
// holds the price and the flags buying it clears, which changes what
// the Director serves (e.g. a password manager clears weak-password,
// so MFA fatigue is no longer weighted up).
// ============================================================

const UPGRADE_CATALOGUE = Object.freeze([
  {
    id: "password-manager",
    name: "Password manager",
    icon: "🔑",
    price: 3000,
    blurb: "Makes and remembers a long, unique password for every account, and won't fill one in on a look-alike site.",
    clearsFlags: ["weak-password"],
  },
  {
    id: "vpn",
    name: "VPN",
    icon: "🛡️",
    price: 2500,
    blurb: "Encrypts your traffic on public Wi-Fi so a fake hotspot sees very little.",
    clearsFlags: ["open-wifi"],
  },
  {
    id: "security-key",
    name: "Hardware security key",
    icon: "🔐",
    price: 6000,
    blurb: "A physical key for sign-ins. It only works on the real site and needs you to touch it, so push spam and cloned portals get nothing.",
    clearsFlags: [],
  },
  {
    id: "antivirus",
    name: "Antivirus",
    icon: "🦠",
    price: 4000,
    blurb: "Catches many malicious downloads, attachments and USB payloads before they run.",
    clearsFlags: ["malware-infected"],
  },
]);

const UPGRADE_BY_ID = Object.fromEntries(UPGRADE_CATALOGUE.map((u) => [u.id, u]));

module.exports = { UPGRADE_CATALOGUE, UPGRADE_BY_ID };
