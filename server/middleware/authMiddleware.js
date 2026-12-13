// ============================================================
// authMiddleware.js — Firebase token verification middleware
// ============================================================
 
const { auth, db } = require("../services/firebaseAdmin");
 
// Verify Firebase ID token from Authorization header
const verifyToken = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "No token provided." });
  }
  const token = authHeader.split("Bearer ")[1];
  try {
    // checkRevoked also rejects disabled accounts, so a suspension takes
    // effect on the very next request instead of when the token expires.
    req.user = await auth.verifyIdToken(token, true);
    return next();
  } catch (error) {
    if (error.code === "auth/user-disabled" || error.code === "auth/id-token-revoked") {
      return res.status(403).json({
        error: "Your account has been suspended. Please contact the administrator.",
        code: "account_suspended",
      });
    }
    return res.status(401).json({ error: "Token is invalid or expired." });
  }
};
 
// Check for the admin custom claim first, then fall back to the
// Firestore role so existing admins keep working during migration.
const requireAdmin = async (req, res, next) => {
  try {
    if (req.user.admin === true) return next();

    const userDoc = await db.collection("users").doc(req.user.uid).get();
    if (!userDoc.exists || userDoc.data().role !== "admin") {
      return res.status(403).json({ error: "Access denied. Admins only." });
    }
    return next();
  } catch {
    return res.status(500).json({ error: "Failed to verify admin role." });
  }
};
 
module.exports = { verifyToken, requireAdmin };