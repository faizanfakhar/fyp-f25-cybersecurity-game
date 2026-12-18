// ============================================================
// PlayPage.jsx — /play: CyberCity full screen. Lazy-loaded by
// App.jsx so the engine chunk is only downloaded here.
// ============================================================

import { useEffect } from "react";
import PhaserGame from "../../game/engine/PhaserGame";
import GameOverlay from "../../game/ui/GameOverlay";
import ScenarioRunner from "../../game/systems/ScenarioRunner";
import { useEncounterStore } from "../../game/store/encounterStore";
import { useTutorialStore } from "../../game/store/tutorialStore";
import { useAuth } from "../../hooks/useAuth";
import { startNativeAppLink } from "../../game/systems/nativeApp";
import { startAudioDirector } from "../../game/audio/AudioDirector";
import { useCaptionStore } from "../../game/store/captionStore";

export default function PlayPage() {
  const uid = useAuth()?.user?.uid ?? null;
  // One ScenarioRunner per visit: it listens to the game's events and
  // talks to the API (world state, Director, encounters).
  useEffect(() => {
    useEncounterStore.getState().reset();
    useTutorialStore.getState().reset();
    useTutorialStore.getState().setOwner(uid); // the intro is remembered per account
    const runner = new ScenarioRunner();
    runner.start();
    return () => runner.stop();
  }, [uid]);
  // Inside the Expo app: pause on background, the back button, fps logs.
  useEffect(() => startNativeAppLink(), []);
  // Music, ambience, stingers and UI sounds (Phase 10).
  useEffect(() => {
    const stop = startAudioDirector();
    return () => {
      stop();
      useCaptionStore.getState().clear();
    };
  }, []);

  return (
    <div className="fixed inset-0 overflow-hidden bg-slate-950">
      <PhaserGame />
      <GameOverlay />
    </div>
  );
}
