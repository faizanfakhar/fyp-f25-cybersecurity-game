// ============================================================
// src/pages/player/MissionsPage.jsx — All Missions Page
// ============================================================

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { signOut } from "firebase/auth";
import { auth } from "../../services/firebase";
import { useAuth } from "../../hooks/useAuth";
import { fetchMissions } from "../../services/apiService";
import {
  Shield, ShieldCheck, Target, Trophy, User,
  LayoutDashboard, LogOut, ChevronRight, Lock,
  Star, Clock, CheckCircle, Loader2,
} from "lucide-react";

const NAV_ITEMS = [
  { icon: LayoutDashboard, label: "Dashboard",   href: "/dashboard",   active: false },
  { icon: Target,          label: "Missions",    href: "/missions",    active: true  },
  { icon: Trophy,          label: "Leaderboard", href: "/leaderboard", active: false },
  { icon: User,            label: "Profile",     href: "/profile",     active: false },
  { icon: ShieldCheck,     label: "Admin",       href: "/admin",       active: false, adminOnly: true },
];

// Not built yet — shown as roadmap cards after the live missions.
const COMING_SOON = [
  {
    id: "ransomware", title: "Ransomware Defense", icon: "🔐", module: "corporate", difficulty: "Hard",
    summary: "Contain a ransomware outbreak before it encrypts critical files.",
    skills: ["Malware Analysis", "Backup Recovery", "Threat Containment"], estMinutes: 25,
  },
  {
    id: "social", title: "Social Engineering Attack", icon: "🎭", module: "general", difficulty: "Medium",
    summary: "Recognise and counter manipulation tactics used to gain access.",
    skills: ["Psychological Awareness", "Verification Protocols", "Security Culture"], estMinutes: 15,
  },
].map((mission) => ({ ...mission, status: "soon", maxScore: null }));

const DIFFICULTY_COLORS = {
  Easy:   "bg-green-500/10 text-green-400 border-green-500/30",
  Medium: "bg-yellow-500/10 text-yellow-400 border-yellow-500/30",
  Hard:   "bg-red-500/10 text-red-400 border-red-500/30",
};

const SECTOR_COLORS = {
  banking:    "bg-blue-500/10 text-blue-400",
  corporate:  "bg-purple-500/10 text-purple-400",
  healthcare: "bg-pink-500/10 text-pink-400",
  general:    "bg-cyan-500/10 text-cyan-400",
};

const SECTORS = ["All", "banking", "corporate", "healthcare", "general"];
const titleCase = (value) => value.charAt(0).toUpperCase() + value.slice(1);

export default function MissionsPage() {
  const navigate = useNavigate();
  const { user, userData, role } = useAuth();
  const [filter, setFilter] = useState("All");
  const [loggingOut, setLoggingOut] = useState(false);
  const [missions, setMissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const loadMissions = () => {
    setLoading(true);
    setLoadError("");
    fetchMissions()
      .then((data) => setMissions(data.missions))
      .catch((err) => setLoadError(err.message))
      .finally(() => setLoading(false));
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(loadMissions, []);

  const displayName = userData?.displayName || user?.displayName || "Player";

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await signOut(auth);
      navigate("/login");
    } catch {
      setLoggingOut(false);
    }
  };

  const all = [...missions, ...COMING_SOON];
  const filtered = filter === "All" ? all : all.filter((m) => m.module === filter);
  const passedCount = missions.filter((mission) => mission.status === "passed").length;
  const availableCount = missions.filter((mission) => mission.status !== "locked").length;
  const totalPoints = missions.reduce((sum, mission) => sum + (mission.maxScore || 0), 0);

  return (
    <div className="min-h-screen bg-[#0D1117] flex">

      {/* Sidebar */}
      <aside className="hidden lg:flex w-64 bg-[#161B22] border-r border-[#30363D] flex-col">
        <div className="p-6 border-b border-[#30363D]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-cyan-500/10 border border-cyan-500/30 rounded-lg flex items-center justify-center">
              <Shield className="text-cyan-400" size={20} />
            </div>
            <div>
              <p className="text-white font-bold text-sm leading-none">CyberGame</p>
              <p className="text-[#8B949E] text-xs mt-0.5">Training Platform</p>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {NAV_ITEMS.filter((item) => !item.adminOnly || role === "admin").map((item) => (
            <button
              key={item.label}
              onClick={() => navigate(item.href)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg
                          text-sm font-medium transition-colors duration-200
                          ${item.active
                            ? "bg-cyan-500/10 text-cyan-400 border border-cyan-500/20"
                            : "text-[#8B949E] hover:text-[#E6EDF3] hover:bg-[#0D1117]"
                          }`}
            >
              <item.icon size={18} />
              {item.label}
              {item.active && <ChevronRight className="ml-auto" size={16} />}
            </button>
          ))}
        </nav>

        <div className="p-4 border-t border-[#30363D]">
          <button
            onClick={handleLogout}
            disabled={loggingOut}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg
                       text-sm font-medium text-[#8B949E]
                       hover:text-red-400 hover:bg-red-500/5 transition-colors"
          >
            <LogOut size={18} />
            {loggingOut ? "Signing out..." : "Sign Out"}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col">

        {/* Header */}
        <header className="sticky top-0 z-40 bg-[#161B22] border-b border-[#30363D] px-6 py-4 flex items-center">
          <div>
            <h1 className="text-white font-semibold">All Missions</h1>
            <p className="text-[#8B949E] text-xs mt-0.5">
              Complete missions to earn points and level up
            </p>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <div className="w-8 h-8 bg-cyan-500/20 border border-cyan-500/30 rounded-full flex items-center justify-center">
              <span className="text-cyan-400 text-sm font-bold">
                {displayName.charAt(0).toUpperCase()}
              </span>
            </div>
          </div>
        </header>

        <main className="flex-1 p-6">

          {/* Stats Row */}
          <div className="grid grid-cols-3 gap-4 mb-6">
            <div className="bg-[#161B22] border border-[#30363D] rounded-xl p-4 flex items-center gap-3">
              <div className="w-10 h-10 bg-cyan-500/10 rounded-lg flex items-center justify-center">
                <Target className="text-cyan-400" size={20} />
              </div>
              <div>
                <p className="text-white font-bold text-lg">{all.length}</p>
                <p className="text-[#8B949E] text-xs">Total Missions</p>
              </div>
            </div>
            <div className="bg-[#161B22] border border-[#30363D] rounded-xl p-4 flex items-center gap-3">
              <div className="w-10 h-10 bg-green-500/10 rounded-lg flex items-center justify-center">
                <CheckCircle className="text-green-400" size={20} />
              </div>
              <div>
                <p className="text-white font-bold text-lg">{availableCount}</p>
                <p className="text-[#8B949E] text-xs">{passedCount} passed · {availableCount} available</p>
              </div>
            </div>
            <div className="bg-[#161B22] border border-[#30363D] rounded-xl p-4 flex items-center gap-3">
              <div className="w-10 h-10 bg-yellow-500/10 rounded-lg flex items-center justify-center">
                <Star className="text-yellow-400" size={20} />
              </div>
              <div>
                <p className="text-white font-bold text-lg">{totalPoints.toLocaleString()}</p>
                <p className="text-[#8B949E] text-xs">Total Points</p>
              </div>
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="flex items-center gap-2 mb-6 flex-wrap">
            {SECTORS.map((sector) => (
              <button
                key={sector}
                onClick={() => setFilter(sector)}
                className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors
                            ${filter === sector
                              ? "bg-cyan-500 text-black"
                              : "bg-[#161B22] border border-[#30363D] text-[#8B949E] hover:text-white"
                            }`}
              >
                {sector === "All" ? sector : titleCase(sector)}
              </button>
            ))}
          </div>

          {/* Missions Grid */}
          {loading && (
            <div className="flex justify-center py-12"><Loader2 className="text-cyan-400 animate-spin" size={28} aria-label="Loading missions" /></div>
          )}
          {loadError && (
            <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-4 mb-4 flex items-center justify-between" role="alert">
              <p className="text-red-300 text-sm">Could not load missions: {loadError}</p>
              <button onClick={loadMissions} className="text-sm text-white border border-[#30363D] px-3 py-1 rounded-lg">Retry</button>
            </div>
          )}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {!loading && filtered.map((mission) => {
              const playable = mission.status === "unlocked" || mission.status === "passed";
              const lockedBy = (mission.lockedBy || [])
                .map((id) => missions.find((m) => m.id === id)?.title || id)
                .join(", ");
              return (
                <div
                  key={mission.id}
                  className={`bg-[#161B22] border rounded-xl p-5 transition-colors duration-200
                              ${mission.status === "passed" ? "border-green-500/30" : "border-[#30363D]"}
                              ${playable ? "hover:border-cyan-500/40" : "opacity-70"}`}
                >
                  <div className="flex items-start gap-4 mb-4">
                    <div className="text-3xl w-12 h-12 bg-[#0D1117] rounded-xl flex items-center justify-center flex-shrink-0">
                      {playable ? mission.icon : "🔒"}
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <h3 className="text-white font-semibold text-sm">{mission.title}</h3>
                        {mission.status === "passed" && (
                          <span className="px-2 py-0.5 bg-green-500/10 text-green-400 text-xs rounded-full border border-green-500/30 flex items-center gap-1">
                            <CheckCircle size={11} /> Passed
                          </span>
                        )}
                        {mission.status === "unlocked" && (
                          <span className="px-2 py-0.5 bg-cyan-500/10 text-cyan-400 text-xs rounded-full border border-cyan-500/30">Ready</span>
                        )}
                        {mission.status === "soon" && (
                          <span className="px-2 py-0.5 bg-[#0D1117] text-[#8B949E] text-xs rounded-full border border-[#30363D]">Coming soon</span>
                        )}
                      </div>
                      <p className="text-[#8B949E] text-xs leading-relaxed">{mission.summary}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 mb-4 flex-wrap">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${SECTOR_COLORS[mission.module]}`}>
                      {titleCase(mission.module)}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium border ${DIFFICULTY_COLORS[mission.difficulty]}`}>
                      {mission.difficulty}
                    </span>
                    <span className="flex items-center gap-1 text-[#8B949E] text-xs">
                      <Clock size={11} />
                      {mission.estMinutes} min
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 mb-4 flex-wrap">
                    {mission.skills.map((skill) => (
                      <span key={skill}
                        className="px-2 py-0.5 bg-[#0D1117] border border-[#30363D] text-[#8B949E] text-xs rounded">
                        {skill}
                      </span>
                    ))}
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-[#30363D]">
                    <span className="text-cyan-400 font-bold text-sm">
                      {mission.maxScore ? `Up to ${mission.maxScore} pts` : "—"}
                      {mission.bestScore != null && (
                        <span className="text-[#8B949E] font-normal ml-2">best {mission.bestScore}</span>
                      )}
                    </span>
                    {playable ? (
                      <button
                        onClick={() => navigate(`/world/${mission.id}`)}
                        className="bg-cyan-500 hover:bg-cyan-400 text-black font-semibold
                                   px-4 py-1.5 rounded-lg text-sm transition-colors flex items-center gap-1.5"
                      >
                        {mission.status === "passed" ? "↻ Replay" : "▶ Start Mission"}
                      </button>
                    ) : (
                      <span className="flex items-center gap-1.5 text-[#8B949E] text-sm text-right">
                        <Lock size={14} />
                        {mission.status === "locked" ? `Pass ${lockedBy} first` : "Locked"}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </main>
      </div>
    </div>
  );
}
