// ============================================================
// ProtectedRoute.jsx — Login check karta hai
// Agar user logged in nahi toh /login pe bhej deta hai
// ============================================================

import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { LoadingScreen } from "../components/LoadingScreen";

export function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();

  // Auth state resolve hone tak wait karo — warna page refresh pe
  // user ko bina wajah /login pe bhej deta tha
  if (loading) return <LoadingScreen />;

  return user ? children : <Navigate to="/login" replace />;
}
