// ============================================================
// content/missions.js — Server-authoritative mission definitions
//
// Only the answer keys and scoring metadata live here. The client
// renders its own UI content; it never receives correctOptionId
// until it submits an answer for that item.
// ============================================================

const MISSIONS = {
  phishing: {
    id: "phishing",
    title: "Phishing Email Detection",
    module: "banking",
    pointsPerItem: 100,
    items: [
      {
        id: 1,
        correctOptionId: "phishing",
        clues: [
          "Sender domain is 'bankislami-verify.com' — not the official 'bankislami.com'",
          "Creates urgency with a 24-hour suspension threat",
          "Link goes to 'bankislami-secure-verify.xyz' — a suspicious domain",
          "Asks for your PIN/password — banks never ask for this",
          "Poor grammar and unprofessional tone",
        ],
      },
      {
        id: 2,
        correctOptionId: "legitimate",
        clues: [],
      },
      {
        id: 3,
        correctOptionId: "phishing",
        clues: [
          "Suspicious domain 'company-jobs-pk.net'",
          "Asks for personal documents and bank details",
          "Requires an upfront payment — a classic scam",
          "Excessive urgency and pressure tactics",
          "Unrealistic salary offer",
        ],
      },
      {
        id: 4,
        correctOptionId: "legitimate",
        clues: [],
      },
    ],
  },

  banking: {
    id: "banking",
    title: "Fake Banking Portal Detection",
    module: "banking",
    pointsPerItem: 100,
    items: [
      {
        id: 1,
        correctOptionId: "fake",
        clues: [
          "URL domain is 'hbl-secure-login.xyz' — not official 'hbl.com'",
          "No SSL certificate — the browser shows 'Not Secure'",
          "Asks for a PIN along with a password — real banks do not",
          "Creates urgency with an 'account suspended' message",
        ],
      },
      {
        id: 2,
        correctOptionId: "legitimate",
        clues: [],
      },
      {
        id: 3,
        correctOptionId: "fake",
        clues: [
          "URL uses HTTP, not HTTPS — completely insecure",
          "Domain is 'ubl-banking-secure.pk.net' — not official 'ubl.com'",
          "Asks for a CNIC number — banks never ask for this online",
          "Extremely urgent language designed to panic users",
        ],
      },
      {
        id: 4,
        correctOptionId: "legitimate",
        clues: [],
      },
      {
        id: 5,
        correctOptionId: "fake",
        clues: [
          "Domain is 'mcb-account-verify.com' — not official 'mcb.com.pk'",
          "Asks for ATM card number and PIN — never give this online",
          "Even with SSL present, the domain is wrong",
          "Requests card details that legitimate banks never ask for online",
        ],
      },
    ],
  },
};

const getMission = (missionId) => MISSIONS[missionId] || null;

const getMissionSummary = (mission) => ({
  id: mission.id,
  title: mission.title,
  module: mission.module,
  pointsPerItem: mission.pointsPerItem,
  totalItems: mission.items.length,
  maxScore: mission.items.length * mission.pointsPerItem,
});

module.exports = { MISSIONS, getMission, getMissionSummary };
