// ============================================================
// StudyGate.jsx — wraps /play. Before a study participant's first
// attack, the consent screen and pre-test come first (/study).
// The quiz itself is never shown inside the game. If the API is
// down, a clear error screen replaces the game.
// ============================================================

import { useCallback, useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { fetchStudyStatus, isApiUnreachable } from "../services/apiService";
import { LoadingScreen } from "../components/LoadingScreen";
import ServiceError from "../components/ServiceError";
import { isNativeApp } from "../services/nativeBridge";

export function StudyGate({ children }) {
  const [state, setState] = useState({ phase: "loading" });
  const navigate = useNavigate();

  const load = useCallback(() => {
    setState({ phase: "loading" });
    fetchStudyStatus()
      .then((status) => setState({ phase: "ok", status }))
      // Only an unreachable server blocks play; any other study error lets the game start.
      .catch((err) => setState(isApiUnreachable(err) ? { phase: "down", message: err.message } : { phase: "ok", status: null }));
  }, []);

  useEffect(load, [load]);

  if (state.phase === "loading") return <LoadingScreen />;
  if (state.phase === "down") return <ServiceError message={state.message} onRetry={load} onBack={isNativeApp() ? null : () => navigate("/dashboard")} />;
  if (["consent", "pre"].includes(state.status?.next)) return <Navigate to="/study" replace state={{ returnTo: "/play" }} />;
  return children;
}
