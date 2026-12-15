// ============================================================
// content/badges.js — Achievement catalogue and award rules (FR-08a)
//
// `evaluateBadges` is pure: given the player's state AFTER the
// attempt has been applied, it returns the ids that are now earned.
// The caller removes the ones the player already holds.
// ============================================================

const { MISSION_LIST } = require("./missions");

const BADGES = [
  { id: "fresh_recruit", icon: "🎓", title: "Fresh Recruit", description: "Pass your first mission" },
  { id: "bank_guardian", icon: "🏦", title: "Bank Guardian", description: "Pass both legacy banking missions (retired in CyberCity Phase 5)" },
  { id: "network_defender", icon: "🛰️", title: "Network Defender", description: "Pass the Corporate Network Breach mission" },
  { id: "patient_protector", icon: "🏥", title: "Patient Protector", description: "Pass the Healthcare Data Breach mission" },
  { id: "perfect_run", icon: "💯", title: "Perfect Run", description: "Finish a mission with 100% accuracy" },
  { id: "speed_demon", icon: "⚡", title: "Speed Demon", description: "Earn at least 75% of a mission's speed bonus" },
  { id: "comeback_kid", icon: "💪", title: "Comeback Kid", description: "Pass a mission you failed before" },
  { id: "cyber_defender", icon: "🛡️", title: "Cyber Defender", description: "Reach 1,000 total points" },
  { id: "full_clearance", icon: "🏆", title: "Full Clearance", description: "Pass every available mission" },
];

const BADGE_BY_ID = Object.fromEntries(BADGES.map((badge) => [badge.id, badge]));

const evaluateBadges = ({ user = {}, mission, result, wasPassed = false, hadFailedBefore = false }) => {
  const passed = new Set(user.completedMissionIds || []);
  const earned = new Set();

  if (passed.size > 0) earned.add("fresh_recruit");
  if (passed.has("phishing") && passed.has("banking")) earned.add("bank_guardian");
  if (passed.has("corporate")) earned.add("network_defender");
  if (passed.has("healthcare")) earned.add("patient_protector");
  if ((user.totalScore || 0) >= 1000) earned.add("cyber_defender");
  // Every mission is retired now (Phase 6), so the catalogue is empty and
  // "every mission" would be true for everyone: only a non-empty catalogue counts.
  if (MISSION_LIST.length > 0 && MISSION_LIST.every((entry) => passed.has(entry.id))) earned.add("full_clearance");

  if (mission && result) {
    // The tutorial is too easy to count towards skill badges.
    if (mission.id !== "tutorial" && result.percentage === 100) earned.add("perfect_run");

    const maxBonus = mission.items.length * (mission.speedBonusMax || 0);
    if (maxBonus > 0 && result.bonusPoints >= maxBonus * 0.75) earned.add("speed_demon");

    if (result.passed && !wasPassed && hadFailedBefore) earned.add("comeback_kid");
  }

  return [...earned];
};

const toBadgeSummary = (id) => BADGE_BY_ID[id] || null;

module.exports = { BADGES, BADGE_BY_ID, evaluateBadges, toBadgeSummary };
