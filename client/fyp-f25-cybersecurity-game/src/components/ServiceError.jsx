// ============================================================
// ServiceError.jsx — a clear full-screen error when the API is
// down or unreachable (Phase 10), with a retry that checks
// /api/health first so the button gives an honest answer.
// ============================================================

import { useState } from "react";
import { checkApiHealth } from "../services/apiService";

export default function ServiceError({ message, onRetry, onBack }) {
  const [checking, setChecking] = useState(false);
  const [stillDown, setStillDown] = useState(false);
  const retry = async () => {
    setChecking(true);
    const up = await checkApiHealth();
    setChecking(false);
    setStillDown(!up);
    if (up) onRetry();
  };
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0D1117] p-6" role="alert">
      <div className="w-[min(92vw,420px)] rounded-2xl border border-[#30363D] bg-[#161B22] p-6 text-center text-slate-200">
        <p className="text-3xl" aria-hidden>
          📡
        </p>
        <h1 className="mt-2 text-lg font-bold text-white">Can't reach the CyberCity server</h1>
        <p className="mt-2 text-sm text-slate-400">{message || "The game server is not answering. Your progress is safe on the server; nothing was lost."}</p>
        {stillDown && <p className="mt-2 text-sm text-amber-300">Still down. Wait a minute and try again.</p>}
        <button onClick={retry} disabled={checking} autoFocus className="mt-5 w-full rounded-lg bg-sky-500 py-2.5 font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-60">
          {checking ? "Checking…" : "Try again"}
        </button>
        {onBack && (
          <button onClick={onBack} className="mt-2 w-full py-2 text-sm text-slate-400 hover:text-slate-200">
            Back to dashboard
          </button>
        )}
      </div>
    </div>
  );
}
