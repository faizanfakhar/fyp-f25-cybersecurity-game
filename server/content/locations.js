// ============================================================
// content/locations.js — CyberCity locations in unlock order
// (GAME_PLAN §3). Home and the Street are open from the start;
// the Mail Centre needs both complete; each later location needs
// the one before it.
// ============================================================

const LOCATIONS = Object.freeze([
  { id: "home", name: "Home", requires: [] },
  { id: "street", name: "The Street", requires: [] },
  { id: "mail", name: "Mail Centre", requires: ["home", "street"] },
  { id: "bank", name: "SecureBank", requires: ["mail"] },
  { id: "office", name: "Nexus Corp", requires: ["bank"] },
  { id: "hospital", name: "City Hospital", requires: ["office"] },
  { id: "plant", name: "Power Plant", requires: ["hospital"] },
]);

const LOCATION_BY_ID = Object.freeze(Object.fromEntries(LOCATIONS.map((l) => [l.id, l])));

module.exports = { LOCATIONS, LOCATION_BY_ID };
