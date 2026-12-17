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
import { Screen } from "./DecisionPanel";
import { useEncounterStore } from "../../store/encounterStore";

export default function MiniGamePanel({ active, launched, onLaunch }) {
  const { gameId, prompt, params, hunt, match, screen } = active.defence;
  const sending = useSending();
  const error = useEncounterStore((s) => s.error);
  const available = hasMiniGame(gameId);
  // The Phaser scene is on screen; if the server refused its result, come
  // back with the error so the player can play again instead of being stuck.
  if (launched && !sending && !error) return null;

  return (
    <Card label={active.title} wide={Boolean(screen)}>
      <Header active={active} />
      {/* e.g. the SIEM alert on the SOC desk before the firewall game (#18) */}
      {screen && <Screen screen={screen} />}
      <p className="text-sm">{prompt}</p>
      <ErrorLine />
      {available ? (
        <PrimaryButton
          disabled={sending}
          onClick={() => {
            onLaunch();
            // Hunts get their segments and Patch Rush its cards (never the answers).
            EventBus.emit(EVENTS.MINIGAME_LAUNCH, { gameId, params: { ...params, ...(hunt ? { hunt } : {}), ...(match ? { match } : {}) } });
          }}
        >
          {sending ? "Checking…" : launched ? "Play again" : "Start"}
        </PrimaryButton>
      ) : (
        <p className="mt-4 rounded-lg bg-slate-800 p-3 text-sm text-slate-300">This mini-game arrives in a later update.</p>
      )}
      {!active.final && (
        <button type="button" onClick={() => EventBus.emit(EVENTS.ENCOUNTER_DEFER)} className="mt-2 w-full py-2 text-sm text-slate-400 hover:text-slate-200">
          Not now
        </button>
      )}
    </Card>
  );
}
