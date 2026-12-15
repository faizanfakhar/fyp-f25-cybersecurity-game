// ============================================================
// FinalTimer.jsx — the final event's banner: a countdown and which
// alert is being handled. Stays on screen above mini-games too.
// ============================================================

import { useEffect, useState } from "react";
import { useEncounterStore } from "../store/encounterStore";
import { secondsUntil, clock } from "../systems/scenarioRuntime";

export default function FinalTimer() {
  const final = useEncounterStore((s) => s.final);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!final) return undefined;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [final]);
  if (!final) return null;
  const left = secondsUntil(final.endsAt, now);
  const done = final.alerts.filter((a) => a.done).length;
  return (
    // Left column, under the meters: clear of the centred defence panels and mini-games.
    <div className="pointer-events-none absolute left-3 top-[8.25rem] z-50 w-44 rounded-xl bg-red-700/95 px-3 py-2 text-center text-white shadow-lg ring-1 ring-red-400" role="timer" aria-live="off">
      <p className="text-[11px] font-bold uppercase tracking-widest">🚨 City-wide alert</p>
      <p className={`text-2xl font-bold tabular-nums ${left <= 30 ? "animate-pulse text-amber-200" : ""}`}>{clock(left)}</p>
      <p className="text-[11px] text-red-100">
        {done} of {final.alerts.length} alerts handled
      </p>
    </div>
  );
}
