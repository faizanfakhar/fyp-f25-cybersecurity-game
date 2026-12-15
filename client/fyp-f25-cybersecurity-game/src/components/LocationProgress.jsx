// ============================================================
// LocationProgress.jsx — CyberCity's seven locations with the
// player's progress (from GET /api/world/state). Replaces the old
// mission catalogue on the Missions page and the dashboard; the old
// missions are retired, and their attempts stay on the Profile.
// ============================================================

import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CheckCircle, Loader2, Lock } from "lucide-react";
import { fetchWorldState, startNewGamePlus } from "../services/apiService";

// Presentation only: names, order and unlocks come from the server.
const ABOUT = {
  home: { icon: "🏠", attacks: "Router setup, fake prize texts, smart devices" },
  street: { icon: "🏙️", attacks: "Fake QR codes, card skimmers, dropped USB sticks" },
  mail: { icon: "📮", attacks: "Phishing emails, courier scams, voice-note fraud" },
  bank: { icon: "🏦", attacks: "Fake banking sites, OTP calls, push-approval fraud" },
  office: { icon: "🏢", attacks: "SIEM triage, brute force, tailgating, deepfake calls" },
  hospital: { icon: "🏥", attacks: "Record snooping, ransomware, device patching" },
  plant: { icon: "⚡", attacks: "Control-system attacks, then the final city-wide attack" },
};

function useWorldLocations() {
  const [locations, setLocations] = useState([]);
  const [story, setStory] = useState({ gameComplete: false, ngPlus: 0, hard: false });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(() => {
    setLoading(true);
    setError("");
    fetchWorldState()
      .then((data) => {
        setLocations(data.locations ?? []);
        setStory({ gameComplete: Boolean(data.gameComplete), ngPlus: data.ngPlus ?? 0, hard: Boolean(data.hard) });
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);
  useEffect(load, [load]);
  return { locations, story, loading, error, reload: load };
}

function statusOf(loc) {
  if (!loc.unlocked) return "locked";
  if (loc.total === 0) return "soon";
  if (loc.completed >= loc.total) return "done";
  return "open";
}

export default function LocationProgress({ compact = false }) {
  const navigate = useNavigate();
  const { locations, story, loading, error, reload } = useWorldLocations();
  const [ngError, setNgError] = useState("");
  const newGamePlus = () => {
    setNgError("");
    startNewGamePlus().then(reload, (err) => setNgError(err.message));
  };

  if (loading) {
    return (
      <div className="flex justify-center py-8">
        <Loader2 className="text-cyan-400 animate-spin" size={24} aria-label="Loading CyberCity progress" />
      </div>
    );
  }
  if (error) {
    return (
      <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-4 flex items-center justify-between" role="alert">
        <p className="text-red-300 text-sm">Could not load your CyberCity progress: {error}</p>
        <button onClick={reload} className="text-sm text-white border border-[#30363D] px-3 py-1 rounded-lg">Retry</button>
      </div>
    );
  }

  const byId = Object.fromEntries(locations.map((l) => [l.id, l.name]));
  const banner = story.gameComplete
    ? "🏆 Story complete: CyberCity is safe."
    : story.ngPlus > 0
      ? `🔥 New Game+ ${story.ngPlus}: every attack on Hard, Cyber Sense off.`
      : null;
  return (
    <>
    {banner && (
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-sm text-amber-200">
        <span>{banner}</span>
        {ngError && <span className="w-full text-xs text-red-300" role="alert">{ngError}</span>}
        {story.gameComplete && !compact && (
          <button
            type="button"
            onClick={newGamePlus}
            className="rounded-lg bg-violet-500 px-3 py-1 text-xs font-semibold text-white hover:bg-violet-400"
            title="Every location again on Hard with Cyber Sense off. Upgrades, XP and stars stay."
          >
            Start New Game+ (Hard)
          </button>
        )}
      </div>
    )}
    <div className={compact ? "space-y-3" : "grid grid-cols-1 lg:grid-cols-2 gap-4"}>
      {locations.map((loc, i) => {
        const status = statusOf(loc);
        const about = ABOUT[loc.id] ?? { icon: "📍", attacks: "" };
        const pct = loc.total ? Math.round((loc.completed / loc.total) * 100) : 0;
        const before = i > 0 ? byId[locations[i - 1].id] : null;
        return (
          <div
            key={loc.id}
            className={`bg-[#161B22] border rounded-xl p-4 flex items-center gap-4 transition-colors
                        ${status === "done" ? "border-green-500/30" : "border-[#30363D]"}
                        ${status === "locked" || status === "soon" ? "opacity-60" : "hover:border-cyan-500/40"}`}
          >
            <div className="text-2xl w-12 h-12 bg-[#0D1117] rounded-xl flex items-center justify-center flex-shrink-0">
              {status === "locked" ? "🔒" : about.icon}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-[#E6EDF3] font-medium text-sm">{loc.name}</p>
                {status === "done" && (
                  <span className="px-2 py-0.5 bg-green-500/10 text-green-400 text-xs rounded-full border border-green-500/30 flex items-center gap-1">
                    <CheckCircle size={11} /> Secured
                  </span>
                )}
                {status === "soon" && (
                  <span className="px-2 py-0.5 bg-[#0D1117] text-[#8B949E] text-xs rounded-full border border-[#30363D]">Coming soon</span>
                )}
              </div>
              {!compact && about.attacks && <p className="text-[#8B949E] text-xs mt-1">{about.attacks}</p>}
              {loc.total > 0 && (
                <div className="mt-2 flex items-center gap-2">
                  <div className="h-1.5 flex-1 rounded-full bg-[#0D1117] overflow-hidden">
                    <div className="h-full bg-cyan-500" style={{ width: `${pct}%` }} />
                  </div>
                  <span className="text-[#8B949E] text-xs tabular-nums">{loc.completed}/{loc.total}</span>
                </div>
              )}
            </div>
            <div className="flex-shrink-0">
              {status === "open" || status === "done" ? (
                <button
                  onClick={() => navigate("/play")}
                  className="bg-cyan-500 hover:bg-cyan-400 text-black text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors"
                >
                  {status === "done" ? "Visit" : "▶ Play"}
                </button>
              ) : (
                <span className="flex items-center gap-1 text-[#8B949E] text-xs text-right">
                  <Lock size={12} /> {status === "locked" && before ? `Secure ${before} first` : "Locked"}
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
    </>
  );
}
