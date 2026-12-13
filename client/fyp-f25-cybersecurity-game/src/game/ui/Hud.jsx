// ============================================================
// Hud.jsx — always-on game HUD: the 3 meters (GAME_PLAN §4),
// location name, objective line and the phone button (P).
// No backdrop-blur here: blurring the live canvas every frame cost up
// to 16 fps on an integrated GPU (sprint-4). Solid backgrounds instead.
// Meters are display placeholders until Phase 3 reads them from
// the server's worldState.
// ============================================================

import EventBus from "../engine/EventBus";
import { EVENTS } from "../engine/events";
import { usePlayerStore, INITIAL_METERS } from "../store/playerStore";
import { useWorldStore } from "../store/worldStore";
import { usePhoneStore, unreadCount } from "../store/phoneStore";

const LOCATION_NAMES = {
  street: "The Street",
  home: "Home",
  mail: "Mail Centre",
  bank: "SecureBank",
  office: "Nexus Corp",
  hospital: "City Hospital",
  plant: "Power Plant",
};

const rupees = (n) => `Rs ${Math.round(n).toLocaleString("en-PK")}`;

function Meter({ label, value, max, color, display }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className="w-44">
      <div className="flex justify-between text-[11px] font-medium text-slate-200">
        <span>{label}</span>
        <span className="tabular-nums">{display ?? `${Math.round(value)}`}</span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-700/70" role="meter" aria-label={label} aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={max}>
        <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${pct}%`, background: color }} />
      </div>
    </div>
  );
}

export default function Hud() {
  const meters = usePlayerStore((s) => s.meters);
  const location = usePlayerStore((s) => s.location);
  const objective = useWorldStore((s) => s.objective);
  const unread = usePhoneStore((s) => unreadCount(s.notifications));

  return (
    <>
      <div className="absolute left-3 top-3 space-y-2 rounded-xl bg-slate-950/80 px-3.5 py-3 shadow-lg">
        <Meter label="Security Health" value={meters.securityHealth} max={100} color="#22c55e" />
        <Meter
          label="Bank Balance"
          value={meters.bankBalance}
          max={INITIAL_METERS.bankBalance}
          color="#eab308"
          display={rupees(meters.bankBalance)}
        />
        <Meter label="Privacy" value={meters.privacy} max={100} color="#38bdf8" />
      </div>

      <div className="absolute left-1/2 top-3 -translate-x-1/2 rounded-xl bg-slate-950/80 px-4 py-2 text-center shadow-lg">
        <div className="text-sm font-semibold text-white">{LOCATION_NAMES[location] ?? location}</div>
        <div className="mt-0.5 max-w-[46ch] text-xs text-slate-300">{objective}</div>
      </div>

      <button
        type="button"
        onClick={() => EventBus.emit(EVENTS.PHONE_TOGGLE)}
        className="pointer-events-auto absolute bottom-4 right-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-900/85 text-2xl shadow-xl ring-1 ring-slate-600 hover:bg-slate-800"
        aria-label={`Phone (P)${unread ? `, ${unread} unread` : ""}`}
        title="Phone (P)"
      >
        📱
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[11px] font-bold text-white">
            {unread}
          </span>
        )}
        <kbd className="absolute -bottom-1 -left-1 rounded bg-slate-700 px-1 text-[10px] text-slate-200">P</kbd>
      </button>
    </>
  );
}
