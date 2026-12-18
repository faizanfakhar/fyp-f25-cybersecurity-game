import { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider }   from "./context/AuthContext";
import { ProtectedRoute } from "./routes/ProtectedRoute";
import { AdminRoute }     from "./routes/AdminRoute";

import LoginPage        from "./pages/auth/LoginPage";
import RegisterPage     from "./pages/auth/RegisterPage";
import PlayerDashboard  from "./pages/player/PlayerDashboard";
import MissionsPage     from "./pages/player/MissionsPage";
import LeaderboardPage  from "./pages/player/LeaderboardPage";
import ProfilePage      from "./pages/player/ProfilePage";
import { LoadingScreen } from "./components/LoadingScreen";
import SettingsSync     from "./components/SettingsSync";
import { StudyGate }    from "./routes/StudyGate";
import StudyPage        from "./pages/player/StudyPage";

// Heavy routes load on demand so the login and dashboard stay small:
// CyberCity pulls in Phaser + three + Enable3D, and the admin panel is
// admin-only.
const PlayPage = lazy(() => import("./pages/player/PlayPage"));
const AdminDashboard = lazy(() => import("./pages/admin/AdminDashboard"));

const lazyPage = (el) => <Suspense fallback={<LoadingScreen />}>{el}</Suspense>;

export default function App() {
  return (
    <AuthProvider>
      <SettingsSync />
      <BrowserRouter>
        <Routes>
          <Route path="/"            element={<Navigate to="/login" replace />} />
          <Route path="/login"       element={<LoginPage />} />
          <Route path="/register"    element={<RegisterPage />} />
          <Route path="/dashboard"   element={<ProtectedRoute><PlayerDashboard /></ProtectedRoute>} />
          <Route path="/missions"    element={<ProtectedRoute><MissionsPage /></ProtectedRoute>} />
          <Route path="/leaderboard" element={<ProtectedRoute><LeaderboardPage /></ProtectedRoute>} />
          <Route path="/profile"     element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
          {/* The old mission player is retired (Phase 6): its links land on the locations page. */}
          <Route path="/mission/:missionId" element={<Navigate to="/missions" replace />} />
          <Route path="/world/:missionId" element={<Navigate to="/missions" replace />} />
          <Route path="/study"       element={<ProtectedRoute><StudyPage /></ProtectedRoute>} />
          <Route path="/play"        element={<ProtectedRoute><StudyGate>{lazyPage(<PlayPage />)}</StudyGate></ProtectedRoute>} />
          <Route path="/admin"       element={<AdminRoute>{lazyPage(<AdminDashboard />)}</AdminRoute>} />
          <Route path="*"            element={<Navigate to="/login" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
