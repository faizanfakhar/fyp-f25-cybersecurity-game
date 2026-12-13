// ============================================================
// PlayPage.jsx — /play: CyberCity full screen. Lazy-loaded by
// App.jsx so the engine chunk is only downloaded here.
// ============================================================

import PhaserGame from "../../game/engine/PhaserGame";
import GameOverlay from "../../game/ui/GameOverlay";

export default function PlayPage() {
  return (
    <div className="fixed inset-0 overflow-hidden bg-slate-950">
      <PhaserGame />
      <GameOverlay />
    </div>
  );
}
