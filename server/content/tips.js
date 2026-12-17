// ============================================================
// content/tips.js — fixed tips, one per CyberCity attack type.
// Used when the AI service is down or no provider is set, so Cyber
// Buddy and the debrief tip always have something useful to say.
// (ai-service/app/buddy.py keeps the same list for its own fallback.)
// ============================================================

const FIXED_TIPS = Object.freeze({
  phishing: "Before you click, read the sender's real address and hover over the link: a look-alike domain is the giveaway.",
  smishing: "Delivery firms and banks don't ask for fees or codes by SMS. Check in the official app instead of tapping the link.",
  vishing: "Hang up and call back on the number printed on your card. A real bank never asks you to read out a code.",
  skimming: "Wiggle the card slot, cover your PIN and prefer ATMs inside a branch.",
  qr: "Check where a QR code leads before paying, and pay through the official app or the machine itself.",
  wifi: "Ask staff for the real network name, and use mobile data or a VPN for anything sensitive on public Wi-Fi.",
  malware: "Install updates only from your device's own settings, and never open double-extension files like .pdf.exe.",
  password: "Use a long passphrase per account and let a password manager remember them.",
  "mfa-fatigue": "Deny sign-in requests you didn't start, then change that password straight away.",
  "social-engineering": "Staff who are really new can be checked: ask for the manager before sharing anything.",
  bec: "Payment details that change by email get a phone call to a number you already have.",
  deepfake: "Verify urgent money requests through a second channel, even when the face and voice look right.",
  "brute-force": "Long unique passwords, MFA and lock-outs stop password guessing.",
  physical: "Let secure doors close behind you; visitors and deliveries go through reception.",
  insider: "Give each person only the access their job needs, and report colleagues who ask for more.",
  privacy: "Only open the records your job needs, and report anyone asking for more.",
  ransomware: "Isolate infected machines fast, protect critical systems first and keep offline backups.",
  iot: "Change default passwords, update firmware and keep devices on their own network.",
  ics: "Trust independent gauges and hard-wired safety systems when screens and reality disagree.",
  coordinated: "When everything happens at once, protect people first, then money, then the rest.",
});

const GENERAL_TIP =
  "Slow down when a message is urgent, check who really sent it, and verify through a channel you already trust.";

const fixedTip = (attackType) => FIXED_TIPS[attackType] || GENERAL_TIP;

module.exports = { FIXED_TIPS, GENERAL_TIP, fixedTip };
