// ============================================================
// src/pages/player/MissionsPage.jsx — CyberCity progress
// The old mission catalogue (played in the retired MissionRunner) is
// gone: every attack now lives in CyberCity. This page shows the
// seven locations and how far the player has got in each.
// ============================================================

import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { signOut } from "firebase/auth";
import { auth } from "../../services/firebase";
import { useAuth } from "../../hooks/useAuth";
import LocationProgress from "../../components/LocationProgress";
import {
  Shield, ShieldCheck, Target, Trophy, User,
  LayoutDashboard, LogOut, ChevronRight, Gamepad2,
} from "lucide-react";

const NAV_ITEMS = [
  { icon: LayoutDashboard, label: "Dashboard",   href: "/dashboard",   active: false },
  { icon: Target,          label: "Missions",    href: "/missions",    active: true  },
  { icon: Trophy,          label: "Leaderboard", href: "/leaderboard", active: false },
  { icon: User,            label: "Profile",     href: "/profile",     active: false },
  { icon: ShieldCheck,     label: "Admin",       href: "/admin",       active: false, adminOnly: true },
];

export default function MissionsPage() {
  const navigate = useNavigate();
  const { user, userData, role } = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);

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
            <h1 className="text-white font-semibold">CyberCity Locations</h1>
            <p className="text-[#8B949E] text-xs mt-0.5">
              Secure each location to unlock the next one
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

        <main className="flex-1 p-6 space-y-6">
          <button
            onClick={() => navigate("/play")}
            className="w-full text-left bg-gradient-to-r from-sky-500/15 to-cyan-500/5 border border-sky-500/30
                       hover:border-sky-400/60 rounded-xl p-5 flex items-center gap-4 transition-colors"
          >
            <div className="w-12 h-12 rounded-xl bg-sky-500/15 flex items-center justify-center flex-shrink-0">
              <Gamepad2 className="text-sky-300" size={24} />
            </div>
            <div className="flex-1">
              <p className="text-white font-semibold">Enter CyberCity</p>
              <p className="text-[#8B949E] text-sm">Every mission now happens in the 3D city. Walk to a location and step through its door.</p>
            </div>
            <ChevronRight className="text-sky-300" size={20} />
          </button>
          <LocationProgress />
          <p className="text-[#8B949E] text-xs">Your results from the earlier missions are kept on your Profile.</p>
        </main>
      </div>
    </div>
  );
}
