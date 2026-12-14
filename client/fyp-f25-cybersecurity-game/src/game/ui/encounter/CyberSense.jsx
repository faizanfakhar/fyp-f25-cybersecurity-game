// ============================================================
// CyberSense.jsx — HUD pulse while an attack is live (GAME_PLAN §9):
// a glowing screen edge and a small shield badge. It never says
// what the answer is; the hint line shows in the defence UI.
// Off when the server sends cyberSense: false (hard / New Game+).
// ============================================================

import { useEncounterStore, ENCOUNTER_PHASE } from "../../store/encounterStore";

export default function CyberSense() {
  const live = useEncounterStore((s) => s.live);
  const phase = useEncounterStore((s) => s.phase);
  const enabled = useEncounterStore((s) => s.active?.cyberSense ?? true);
  if (!live || !enabled || phase === ENCOUNTER_PHASE.DEBRIEF) return null;
  return (
    <>
      <div aria-hidden className="cyber-sense-edge absolute inset-0" />
      <div className="absolute right-4 top-3 flex items-center gap-1.5 rounded-full bg-amber-500/90 px-3 py-1 text-xs font-semibold text-slate-950 shadow-lg" role="status">
        <span className="animate-pulse">🛡️</span> Cyber Sense: something is off
      </div>
    </>
  );
}
