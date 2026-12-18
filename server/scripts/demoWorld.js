// ============================================================
// scripts/demoWorld.js — prepare an account for a demo
//
// Usage:
//   npm run demo-world -- <email-or-uid> <location> --yes
//
// Marks every required scenario of the locations before <location>
// as blocked (2 stars) so <location> is open and unplayed, e.g.
// `plant` for the Power Plant and the final attack. REPLACES the
// account's CyberCity progress, meters and upgrades: use a demo
// account, never a study participant's.
// ============================================================

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const { Timestamp } = require("firebase-admin/firestore");
const { auth, db } = require("../services/firebaseAdmin");
const { SCENARIOS } = require("../content/scenarios");
const { demoWorld } = require("../services/demoWorld");
const { calculateLevel } = require("../services/scoring");

const [identifier, location] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const confirmed = process.argv.includes("--yes");

if (!identifier || !location) {
  console.error("Usage: npm run demo-world -- <email-or-uid> <location> --yes");
  process.exit(1);
}

(async () => {
  try {
    const world = demoWorld(SCENARIOS, location);
    const user = identifier.includes("@") ? await auth.getUserByEmail(identifier) : await auth.getUser(identifier);
    if (!confirmed) {
      console.log(`This replaces the CyberCity progress of ${user.email || user.uid}.`);
      console.log(`${world.completed.length} scenarios would be marked blocked; open: ${world.unlockedLocations.join(", ")}.`);
      console.log("Run again with --yes to do it.");
      return;
    }
    await db.collection("users").doc(user.uid).set(
      { worldState: world, totalScore: world.xp, level: calculateLevel(world.xp), lastActiveAt: Timestamp.now() },
      { merge: true },
    );
    console.log(`✅ ${user.email || user.uid}: ${world.completed.length} scenarios blocked, ${world.xp} XP.`);
    console.log(`   Open: ${world.unlockedLocations.join(", ")}. Reload /play.`);
  } catch (error) {
    console.error("❌", error.message);
    process.exitCode = 1;
  }
})();
