// ============================================================
// AuthContext.jsx — Poori app ka auth state yahan manage hota hai
// useAuth() hook (src/hooks/useAuth.js) se kisi bhi component
// mein user, role aur userData milta hai
// ============================================================

import { useState, useEffect } from "react";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { auth, db } from "../services/firebase";
import { AuthContext } from "./authContextValue";

export function AuthProvider({ children }) {
  const [user,     setUser]     = useState(null); // Firebase user object
  const [role,     setRole]     = useState(null); // "player" ya "admin"
  const [userData, setUserData] = useState(null); // Firestore se poora user doc
  const [loading,  setLoading]  = useState(true); // Auth resolve ho raha hai?

  useEffect(() => {
    let unsubscribeSnapshot = null;

    const unsubscribeAuth = onAuthStateChanged(auth, (firebaseUser) => {
      if (firebaseUser) {
        setUser(firebaseUser);

        // Naya session start — role abhi confirm nahi hua, guards wait karein
        setRole(null);
        setLoading(true);

        // Real-time listener — score/level turant update hota hai
        unsubscribeSnapshot = onSnapshot(
          doc(db, "users", firebaseUser.uid),
          (docSnap) => {
            if (docSnap.exists()) {
              const data = docSnap.data();
              // Suspended while signed in: end the session and say why.
              if (data.isActive === false) {
                sessionStorage.setItem(
                  "authNotice",
                  "Your account has been suspended. Please contact the administrator."
                );
                signOut(auth);
                return;
              }
              setUserData(data);
              setRole(data.role || "player");
            }
            // Role milne ke baad hi loading false — warna AdminRoute
            // role=null dekh ke user ko /dashboard pe bhej deta tha
            setLoading(false);
          },
          (err) => {
            console.error("Firestore listener error:", err);
            setLoading(false);
          }
        );
      } else {
        // Logout ho gaya — sab clear karo
        setUser(null);
        setRole(null);
        setUserData(null);
        setLoading(false);
        if (unsubscribeSnapshot) unsubscribeSnapshot();
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeSnapshot) unsubscribeSnapshot();
    };
  }, []);

  const value = { user, role, userData, loading };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}
