// Non-component helpers for the encounter overlays (kept out of the
// .jsx files so React fast refresh keeps working).
import EventBus from "../../engine/EventBus";
import { EVENTS } from "../../engine/events";
import { useEncounterStore, ENCOUNTER_PHASE } from "../../store/encounterStore";

export const respond = (body) => EventBus.emit(EVENTS.ENCOUNTER_RESPOND, body);

export function useSending() {
  return useEncounterStore((s) => s.phase === ENCOUNTER_PHASE.SENDING);
}
