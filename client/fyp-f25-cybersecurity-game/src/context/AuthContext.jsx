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
import { isNativeApp, startNativeBridge, useNativeAuthStore } from "../services/nativeBridge";
import { fetchMyProfile } from "../services/apiService";

/**
 * Inside the Expo app the page never signs in to Firebase itself: the app
 * posts its ID token over the bridge and the profile comes from the API.
 */
function useNativeAuth() {
  const status = useNativeAuthStore((s) => s.status);
  const bridgeUser = useNativeAuthStore((s) => s.user);
  const [profile, setProfile] = useState(null);
  const uid = bridgeUser?.uid ?? null;

  useEffect(() => {
    startNativeBridge();
  }, []);

  useEffect(() => {
    if (!uid) return undefined;
    let cancelled = false;
    fetchMyProfile()
      .then(({ user }) => !cancelled && setProfile({ uid, data: user }))
      .catch(() => !cancelled && setProfile({ uid, data: null }));
    return () => {
      cancelled = true;
    };
  }, [uid]);

  const signedIn = (status === "ready" || status === "refreshing") && uid;
  const loaded = profile?.uid === uid;
  return {
    user: signedIn ? { ...bridgeUser, nativeApp: true } : null,
    role: signedIn && loaded ? profile.data?.role || "player" : null,
    userData: signedIn && loaded ? profile.data : null,
    // Wait for the token, then for the profile; "signed-out" ends the wait.
    loading: status === "waiting" || status === "idle" || Boolean(signedIn && !loaded),
  };
}

const NATIVE = isNativeApp();

export function AuthProvider({ children }) {
  if (NATIVE) return <NativeAuthProvider>{children}</NativeAuthProvider>;
  return <FirebaseAuthProvider>{children}</FirebaseAuthProvider>;
}

function NativeAuthProvider({ children }) {
  const value = useNativeAuth();
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

function FirebaseAuthProvider({ children }) {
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
