// ============================================================
// firebaseAdmin.js — Firebase Admin SDK setup (v14)
// ============================================================

const { initializeApp, getApps, cert } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { getAuth } = require("firebase-admin/auth");

// The Firebase emulators (e2e tests) need no service account: the Admin
// SDK reads FIRESTORE_EMULATOR_HOST / FIREBASE_AUTH_EMULATOR_HOST itself.
const usingEmulators = Boolean(process.env.FIRESTORE_EMULATOR_HOST && process.env.FIREBASE_AUTH_EMULATOR_HOST);

if (!getApps().length && usingEmulators) {
  initializeApp({ projectId: process.env.FIREBASE_PROJECT_ID || "demo-cybercity" });
} else if (!getApps().length) {
  // Fix private key format — handles both escaped and unescaped newlines
  const privateKey = process.env.FIREBASE_PRIVATE_KEY
    ? process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n").replace(/\n/g, "\n")
    : undefined;

  initializeApp({
    credential: cert({
      projectId:   process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey,
    }),
  });
}

const db   = getFirestore();
const auth = getAuth();

module.exports = { auth, db };