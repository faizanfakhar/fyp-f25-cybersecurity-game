// ============================================================
// AdminRoute.jsx — Admin role check karta hai
// Player agar /admin pe jaane ki koshish kare toh /dashboard pe
// ============================================================

import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { LoadingScreen } from "../components/LoadingScreen";

export function AdminRoute({ children }) {
  const { user, role, loading } = useAuth();

  // Role abhi confirm nahi hua — intezaar karo, redirect mat karo
  if (loading) return <LoadingScreen />;

  if (!user)            return <Navigate to="/login"     replace />;
  if (role !== "admin") return <Navigate to="/dashboard" replace />;
  return children;
}
