// ============================================================
// EncounterOverlay.jsx — shows the right defence UI for the active
// encounter (GAME_PLAN §7), then the debrief. State comes from
// encounterStore; answers go out on the EventBus to ScenarioRunner.
// ============================================================

import { useState } from "react";
import { useEncounterStore, ENCOUNTER_PHASE as P } from "../../store/encounterStore";
import DecisionPanel from "./DecisionPanel";
import DialogueOverlay from "./DialogueOverlay";
import InvestigationPanel from "./InvestigationPanel";
import MiniGamePanel from "./MiniGamePanel";
import DebriefCard from "./DebriefCard";
import CyberSense from "./CyberSense";

function Defence() {
  const active = useEncounterStore((s) => s.active);
  const talk = useEncounterStore((s) => s.talk);
  const [launchedFor, setLaunchedFor] = useState(null);
  if (!active) return null;
  switch (active.defence.type) {
    case "D":
      return <DecisionPanel key={active.id} active={active} />;
    case "T":
      return talk ? <DialogueOverlay active={active} talk={talk} /> : null;
    case "I":
      return <InvestigationPanel key={active.id} active={active} />;
    case "M":
      return <MiniGamePanel active={active} launched={launchedFor === active.id} onLaunch={() => setLaunchedFor(active.id)} />;
    default:
      return null;
  }
}

export default function EncounterOverlay() {
  const phase = useEncounterStore((s) => s.phase);
  const result = useEncounterStore((s) => s.result);
  const hasActive = useEncounterStore((s) => Boolean(s.active));

  return (
    <>
      <CyberSense />
      {phase === P.SENDING && !hasActive && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-950/40">
          <div className="rounded-xl bg-slate-900 px-4 py-2 text-sm text-slate-200">Something is happening…</div>
        </div>
      )}
      {(phase === P.DEFENCE || (phase === P.SENDING && hasActive)) && <Defence />}
      {phase === P.DEBRIEF && result && <DebriefCard result={result} />}
    </>
  );
}
