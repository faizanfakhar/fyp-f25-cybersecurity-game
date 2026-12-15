// ============================================================
// endingContent.js — words for the ending: cutscene captions, the
// results screen's labels and the credits (asset credits match
// docs/ASSETS.md). Pure data and formatting, unit tested.
// ============================================================

/** Cutscene captions: [text, seconds on screen]. */
export const CAPTIONS = Object.freeze([
  ["The alarms across CyberCity fall silent, one by one.", 5],
  ["The hospital's screens come back. The bank's customers keep their savings. The turbines never stopped.", 6],
  ["No firewall did it alone. Someone checked the sender, called back on a known number, and refused to approve a login they didn't start.", 7],
  ["That someone was you.", 4],
  ["Attackers will try again tomorrow, with new names and new stories. The habits you built still work.", 6],
]);

/** Every CyberCity attack type (server CITY_ATTACK_TYPES) in plain words. */
export const ATTACK_NAMES = Object.freeze({
  phishing: "Phishing emails",
  smishing: "Scam text messages",
  vishing: "Scam phone calls",
  malware: "Malware",
  wifi: "Fake Wi-Fi",
  physical: "Physical access (tailgating, USB drives)",
  skimming: "Card skimmers",
  qr: "Fake QR codes",
  ransomware: "Ransomware",
  "mfa-fatigue": "MFA approval spam",
  "social-engineering": "Social engineering",
  bec: "Payment-change emails",
  deepfake: "Deepfake calls",
  insider: "Insider data theft",
  iot: "Insecure smart devices",
  ics: "Attacks on control systems",
  "brute-force": "Password guessing",
  password: "Weak passwords",
  privacy: "Oversharing personal data",
  coordinated: "Coordinated attacks",
});

/** Readable name of an attack type ("bec" → "Payment-change emails"). */
export const attackName = (type) => ATTACK_NAMES[type] ?? String(type ?? "").replace(/-/g, " ");

/** Play time from milliseconds: "1 h 12 min", "47 min", "under a minute". */
export function playTime(ms) {
  const min = Math.floor((Number(ms) || 0) / 60000);
  if (min < 1) return "under a minute";
  const h = Math.floor(min / 60);
  return h ? `${h} h ${min % 60} min` : `${min} min`;
}

/** Percentage of attacks blocked, 0 when none were faced. */
export const blockRate = (blocked, faced) => (faced > 0 ? Math.round((blocked / faced) * 100) : 0);

/** Credits, top to bottom: [heading, lines]. */
export const CREDITS = Object.freeze([
  ["CyberCity", ["An AI-Driven Cybersecurity Awareness Game with Virtual Environment and Industrial Simulation", "Final Year Project F25-32 · BS Software Engineering", "The University of Lahore"]],
  ["Made with", ["Phaser 3 and Enable3D (three.js, ammo.js physics)", "React, Vite, Tailwind CSS and Zustand", "Express, Firebase Authentication and Cloud Firestore", "FastAPI for the AI service"]],
  [
    "3D models",
    [
      "All models are CC0 (public domain) packs by Kenney (www.kenney.nl):",
      "City Kit (Commercial), City Kit (Suburban), City Kit (Roads)",
      "Car Kit · Furniture Kit · Mini Characters",
      "Buildings, consoles, turbines and gauges are our own low-poly shapes.",
    ],
  ],
  ["Sound", ["Every sound effect and the plant hum are synthesised in the browser with Web Audio: no recorded audio is used."]],
  ["A note on the stories", ["Every person, bank, courier, company and plant in CyberCity is fictional.", "The attacks are simplified to teach how to recognise and stop them."]],
  ["Thank you for playing", ["Stay curious. Stay sceptical. Stay safe."]],
]);
