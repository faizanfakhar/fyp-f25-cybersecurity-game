// ============================================================
// firebase.js — Firebase ko initialize karo
// Yeh file poori app mein import hogi
// ============================================================
 
import { initializeApp } from "firebase/app";
import { getAuth, connectAuthEmulator } from "firebase/auth";
import { getFirestore, connectFirestoreEmulator } from "firebase/firestore";
 
// .env file se values aati hain — kabhi hardcode mat karo
const firebaseConfig = {
  apiKey:            import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain:        import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId:         import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket:     import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId:             import.meta.env.VITE_FIREBASE_APP_ID,
};
 
const app  = initializeApp(firebaseConfig);
 
export const auth = getAuth(app);      // Authentication ke liye
export const db   = getFirestore(app); // Database ke liye

// End-to-end tests (e2e/) run against the local Firebase emulators.
if (import.meta.env.VITE_FIREBASE_EMULATORS === "true") {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
}
export default app;