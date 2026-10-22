// ============================================================
// scripts/setAdminClaim.js — Grant admin access
//
// Usage:
//   npm run set-admin -- <uid-or-email>
//
// This sets the `admin: true` custom claim and mirrors the role in
// Firestore. The user must sign out and back in (or refresh their
// ID token) before the claim appears in their token.
// ============================================================

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const { auth, db } = require("../services/firebaseAdmin");

const identifier = process.argv[2];

if (!identifier) {
  console.error("Usage: npm run set-admin -- <uid-or-email>");
  process.exit(1);
}

(async () => {
  try {
    const user = identifier.includes("@")
      ? await auth.getUserByEmail(identifier)
      : await auth.getUser(identifier);

    await auth.setCustomUserClaims(user.uid, { admin: true });
    await db.collection("users").doc(user.uid).set({ role: "admin" }, { merge: true });

    console.log(`✅ Admin claim set for ${user.email || user.uid}`);
    console.log("   The user must sign out and back in to refresh the token.");
  } catch (error) {
    console.error("❌ Failed to set admin claim:", error.message);
    process.exitCode = 1;
  }
})();
