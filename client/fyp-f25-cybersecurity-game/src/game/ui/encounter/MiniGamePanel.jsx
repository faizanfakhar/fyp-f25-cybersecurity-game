// ============================================================
// MiniGamePanel.jsx — Mini-game (M) defence: how-to card, then
// the launcher runs the 2D Phaser scene on top of the world. Its
// result goes to the server through ScenarioRunner. A game that
// is not built yet can be left for later (the encounter stays open).
// ============================================================

import EventBus from "../../engine/EventBus";
import { EVENTS } from "../../engine/events";
import { hasMiniGame } from "../../minigames/registry";
import { Card, Header, ErrorLine, PrimaryButton } from "./common";
import { useSending } from "./actions";

export default function MiniGamePanel({ active, launched, onLaunch }) {
  const { gameId, prompt, params, hunt } = active.defence;
  const sending = useSending();
  const available = hasMiniGame(gameId);
  if (launched && !sending) return null; // the Phaser scene is on screen

  return (
    <Card label={active.title}>
      <Header active={active} />
      <p className="text-sm">{prompt}</p>
      <ErrorLine />
      {available ? (
        <PrimaryButton
          disabled={sending}
          onClick={() => {
            onLaunch();
            // Red-Flag Hunt gets its segments (never which are warning signs).
            EventBus.emit(EVENTS.MINIGAME_LAUNCH, { gameId, params: hunt ? { ...params, hunt } : params });
          }}
        >
          {sending ? "Checking…" : "Start"}
        </PrimaryButton>
      ) : (
        <p className="mt-4 rounded-lg bg-slate-800 p-3 text-sm text-slate-300">This mini-game arrives in a later update.</p>
      )}
      <button type="button" onClick={() => EventBus.emit(EVENTS.ENCOUNTER_DEFER)} className="mt-2 w-full py-2 text-sm text-slate-400 hover:text-slate-200">
        Not now
      </button>
    </Card>
  );
}
