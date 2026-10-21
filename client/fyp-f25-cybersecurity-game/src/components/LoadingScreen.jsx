// ============================================================
// LoadingScreen.jsx — Auth resolve hone tak dikhta hai
// Route guards use karte hain taake user ko bina wajah
// /login pe na bheja jaaye
// ============================================================

import { RefreshCw } from "lucide-react";

export function LoadingScreen() {
  return (
    <div className="min-h-screen bg-[#0D1117] flex items-center justify-center">
      <div className="text-center">
        <RefreshCw className="text-[#8B949E] animate-spin mx-auto mb-3" size={28} />
        <p className="text-[#8B949E] text-sm">Verifying session...</p>
      </div>
    </div>
  );
}
