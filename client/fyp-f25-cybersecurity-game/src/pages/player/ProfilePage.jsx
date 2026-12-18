// ============================================================
// src/pages/player/ProfilePage.jsx — Profile Page
// ============================================================

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { signOut } from "firebase/auth";
import { auth } from "../../services/firebase";
import { useAuth } from "../../hooks/useAuth";
import { levelProgress } from "../../utils/level";
import { fetchBadges, fetchAttemptHistory } from "../../services/apiService";
import StudyBanner from "../../components/StudyBanner";
import SettingsPanel from "../../game/ui/SettingsPanel";
import {
  Shield, ShieldCheck, Target, Trophy, User,
  LayoutDashboard, LogOut, ChevronRight, Star,
  Zap, CheckCircle,
} from "lucide-react";

const NAV_ITEMS = [
  { icon: LayoutDashboard, label: "Dashboard",   href: "/dashboard",   active: false },
  { icon: Target,          label: "Missions",    href: "/missions",    active: false },
  { icon: Trophy,          label: "Leaderboard", href: "/leaderboard", active: false },
  { icon: User,            label: "Profile",     href: "/profile",     active: true  },
  { icon: ShieldCheck,     label: "Admin",       href: "/admin",       active: false, adminOnly: true },
];

export default function ProfilePage() {
  const navigate   = useNavigate();
  const { user, userData, role } = useAuth();

  const displayName       = userData?.displayName || user?.displayName || "Player";
  const email             = userData?.email        || user?.email       || "";
  const level             = userData?.level             ?? 1;
  const totalScore        = userData?.totalScore        ?? 0;
  const missionsCompleted = userData?.missionsCompleted ?? 0;
  const xp = levelProgress(totalScore, level);

  const [achievements, setAchievements] = useState([]);
  const [badgeError, setBadgeError] = useState("");

  // Badges are awarded by the server; the profile only displays them.
  // Re-fetch when mission count changes so a fresh award shows up.
  useEffect(() => {
    fetchBadges()
      .then((data) => { setAchievements(data.badges); setBadgeError(""); })
      .catch((err) => setBadgeError(err.message));
  }, [missionsCompleted]);

  // Finished mission attempts, including missions retired into CyberCity.
  const [history, setHistory] = useState([]);
  const [historyError, setHistoryError] = useState("");
  useEffect(() => {
    fetchAttemptHistory()
      .then((data) => { setHistory(data.attempts); setHistoryError(""); })
      .catch((err) => setHistoryError(err.message));
  }, [missionsCompleted]);

  const handleLogout = async () => {
    await signOut(auth);
    navigate("/login");
  };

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
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg
                       text-sm font-medium text-[#8B949E]
                       hover:text-red-400 hover:bg-red-500/5 transition-colors"
          >
            <LogOut size={18} />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main */}
      <div className="flex-1 flex flex-col overflow-y-auto">

        <header className="sticky top-0 z-40 bg-[#161B22] border-b border-[#30363D] px-6 py-4">
          <h1 className="text-white font-semibold">My Profile</h1>
          <p className="text-[#8B949E] text-xs mt-0.5">Your cybersecurity training progress</p>
        </header>

        <main className="flex-1 p-6 space-y-6">

          {/* Profile Card */}
          <div className="bg-[#161B22] border border-[#30363D] rounded-xl p-6">
            <div className="flex items-center gap-6">
              <div className="w-20 h-20 bg-cyan-500/15 border-2 border-cyan-500/50
                              rounded-full flex items-center justify-center flex-shrink-0">
                <span className="text-cyan-400 text-3xl font-bold">
                  {displayName.charAt(0).toUpperCase()}
                </span>
              </div>
              <div className="flex-1">
                <h2 className="text-white text-xl font-bold">{displayName}</h2>
                <p className="text-[#8B949E] text-sm mt-1">{email}</p>
                <div className="flex items-center gap-2 mt-3">
                  <span className="px-3 py-1 bg-purple-500/10 border border-purple-500/30
                                   rounded-full text-purple-400 text-xs font-semibold">
                    ⚡ Level {level} Cyber Defender
                  </span>
                  <span className="px-3 py-1 bg-cyan-500/10 border border-cyan-500/30
                                   rounded-full text-cyan-400 text-xs font-semibold">
                    🎯 {missionsCompleted} Missions
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Stats Grid */}
          <div className="grid grid-cols-3 gap-4">
            <div className="bg-[#161B22] border border-[#30363D] rounded-xl p-5">
              <div className="flex items-center justify-between mb-3">
                <p className="text-[#8B949E] text-xs font-medium uppercase tracking-wider">Total Score</p>
                <Star className="text-yellow-400" size={16} />
              </div>
              <p className="text-3xl font-bold text-white">{totalScore.toLocaleString()}</p>
              <p className="text-[#8B949E] text-xs mt-2">
                Keep training to climb the leaderboard.
              </p>
            </div>

            <div className="bg-[#161B22] border border-[#30363D] rounded-xl p-5">
              <div className="flex items-center justify-between mb-3">
                <p className="text-[#8B949E] text-xs font-medium uppercase tracking-wider">Current Level</p>
                <Zap className="text-purple-400" size={16} />
              </div>
              <p className="text-3xl font-bold text-white">{level}</p>
              <div className="mt-3">
                <div className="flex justify-between text-xs text-[#8B949E] mb-1">
                  <span>XP Progress</span>
                  <span>{xp.current} / {xp.needed}</span>
                </div>
                <div className="h-1.5 bg-[#30363D] rounded-full overflow-hidden">
                  <div className="h-full bg-purple-500 rounded-full" style={{ width: `${xp.percent}%` }} />
                </div>
              </div>
            </div>

            <div className="bg-[#161B22] border border-[#30363D] rounded-xl p-5">
              <div className="flex items-center justify-between mb-3">
                <p className="text-[#8B949E] text-xs font-medium uppercase tracking-wider">Missions Done</p>
                <Target className="text-cyan-400" size={16} />
              </div>
              <p className="text-3xl font-bold text-white">{missionsCompleted}</p>
              <p className="text-[#8B949E] text-xs mt-2">Missions completed</p>
            </div>
          </div>

          {/* Achievements */}
          <div className="bg-[#161B22] border border-[#30363D] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#30363D]">
              <h2 className="text-white font-semibold">Achievements</h2>
              <p className="text-[#8B949E] text-xs mt-0.5">
                {achievements.filter(a => a.earned).length} of {achievements.length} earned
              </p>
              {badgeError && <p className="text-red-400 text-xs mt-1" role="alert">Could not load badges: {badgeError}</p>}
            </div>
            <div className="divide-y divide-[#30363D]">
              {achievements.map((item) => (
                <div
                  key={item.id}
                  className={`flex items-center gap-4 px-6 py-4
                              ${!item.earned ? "opacity-40" : ""}`}
                >
                  <span className="text-2xl">{item.icon}</span>
                  <div className="flex-1">
                    <p className="text-[#E6EDF3] text-sm font-medium">{item.title}</p>
                    <p className="text-[#8B949E] text-xs mt-0.5">{item.description}</p>
                  </div>
                  {item.earned && <CheckCircle className="text-green-400" size={18} />}
                </div>
              ))}
            </div>
          </div>

          {/* Mission history */}
          <div className="bg-[#161B22] border border-[#30363D] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#30363D]">
              <h2 className="text-white font-semibold">Mission history</h2>
              <p className="text-[#8B949E] text-xs mt-0.5">
                Your finished missions. Retired ones now live in CyberCity.
              </p>
              {historyError && <p className="text-red-400 text-xs mt-1" role="alert">Could not load history: {historyError}</p>}
            </div>
            {history.length === 0 && !historyError && (
              <p className="px-6 py-4 text-[#8B949E] text-sm">No missions finished yet.</p>
            )}
            <div className="divide-y divide-[#30363D]">
              {history.map((a) => (
                <div key={a.id} className="flex items-center gap-4 px-6 py-3">
                  <span className="text-xl">{a.icon}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-[#E6EDF3] text-sm font-medium">
                      {a.title}
                      {a.retired && <span className="ml-2 rounded bg-[#30363D] px-1.5 py-0.5 text-[10px] text-[#8B949E]">retired</span>}
                    </p>
                    <p className="text-[#8B949E] text-xs mt-0.5">
                      {a.completedAt ? new Date(a.completedAt).toLocaleDateString() : ""}
                      {a.percentage !== null ? ` · ${a.percentage}%` : ""} · {a.score} pts
                    </p>
                  </div>
                  <span className={`text-xs font-semibold ${a.passed ? "text-green-400" : "text-red-400"}`}>
                    {a.passed ? "Passed" : "Not passed"}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Settings: saved to your profile, used on every device (Phase 10) */}
          <section className="bg-[#161B22] border border-[#30363D] rounded-xl p-6" aria-labelledby="settings-title">
            <h2 id="settings-title" className="text-white font-semibold">Game settings</h2>
            <p className="text-[#8B949E] text-xs mt-0.5 mb-4">Saved to your account. The same panel is in the game's pause menu.</p>
            <div className="max-w-md text-slate-100">
              <SettingsPanel />
            </div>
          </section>

          <StudyBanner withWithdraw />

        </main>
      </div>
    </div>
  );
}
