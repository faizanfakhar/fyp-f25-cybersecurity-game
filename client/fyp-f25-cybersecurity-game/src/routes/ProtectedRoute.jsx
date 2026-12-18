// ============================================================
// ProtectedRoute.jsx — Login check karta hai
// Agar user logged in nahi toh /login pe bhej deta hai
// ============================================================

import { Navigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { LoadingScreen } from "../components/LoadingScreen";
import { isNativeApp, postToNative } from "../services/nativeBridge";

// Inside the Expo app the page cannot sign in itself: the app does.
function SignInInApp() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-950 p-6 text-center text-slate-200">
      <p>Your session ended. Sign in again in the CyberCity app.</p>
      <button onClick={() => postToNative("exit")} className="rounded-lg bg-sky-500 px-5 py-2 font-semibold text-slate-950">
        Back to the app
      </button>
    </div>
  );
}

export function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();

  // Auth state resolve hone tak wait karo — warna page refresh pe
  // user ko bina wajah /login pe bhej deta tha
  if (loading) return <LoadingScreen />;

  if (!user && isNativeApp()) return <SignInInApp />;
  return user ? children : <Navigate to="/login" replace />;
}
