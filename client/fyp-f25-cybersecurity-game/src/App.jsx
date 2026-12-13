import { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider }   from "./context/AuthContext";
import { ProtectedRoute } from "./routes/ProtectedRoute";
import { AdminRoute }     from "./routes/AdminRoute";

import LoginPage        from "./pages/auth/LoginPage";
import RegisterPage     from "./pages/auth/RegisterPage";
import PlayerDashboard  from "./pages/player/PlayerDashboard";
import AdminDashboard   from "./pages/admin/AdminDashboard";
import MissionRunner    from "./game/MissionRunner";
import MissionsPage     from "./pages/player/MissionsPage";
import LeaderboardPage  from "./pages/player/LeaderboardPage";
import ProfilePage      from "./pages/player/ProfilePage";
import { LoadingScreen } from "./components/LoadingScreen";

// CyberCity pulls in Phaser + three + Enable3D: load it only on /play.
const PlayPage = lazy(() => import("./pages/player/PlayPage"));

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/"            element={<Navigate to="/login" replace />} />
          <Route path="/login"       element={<LoginPage />} />
          <Route path="/register"    element={<RegisterPage />} />
          <Route path="/dashboard"   element={<ProtectedRoute><PlayerDashboard /></ProtectedRoute>} />
          <Route path="/missions"    element={<ProtectedRoute><MissionsPage /></ProtectedRoute>} />
          <Route path="/leaderboard" element={<ProtectedRoute><LeaderboardPage /></ProtectedRoute>} />
          <Route path="/profile"     element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
          <Route path="/mission/:missionId" element={<ProtectedRoute><MissionRunner /></ProtectedRoute>} />
          <Route path="/world/:missionId" element={<ProtectedRoute><MissionRunner world /></ProtectedRoute>} />
          <Route path="/play"        element={<ProtectedRoute><Suspense fallback={<LoadingScreen />}><PlayPage /></Suspense></ProtectedRoute>} />
          <Route path="/admin"       element={<AdminRoute><AdminDashboard /></AdminRoute>} />
          <Route path="*"            element={<Navigate to="/login" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
