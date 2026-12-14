// ============================================================
// InvestigationPanel.jsx — Investigation (I) defence, the React
// half: lists the hotspots glowing in 3D (click them there or
// here), then the player decides what to do. No dim backdrop, so
// the framed object stays visible.
// ============================================================

import { useState } from "react";
import EventBus from "../../engine/EventBus";
import { EVENTS } from "../../engine/events";
import { useEncounterStore } from "../../store/encounterStore";
import { Header, ErrorLine, PrimaryButton } from "./common";
import { respond, useSending } from "./actions";

export default function InvestigationPanel({ active }) {
  const { prompt, hotspots, decision } = active.defence;
  const flagged = useEncounterStore((s) => s.flagged);
  const [decisionId, setDecisionId] = useState(null);
  const sending = useSending();

  return (
    <div className="pointer-events-auto absolute bottom-4 right-4 top-4 flex w-[min(92vw,380px)] flex-col overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900/95 p-5 text-slate-100 shadow-2xl" role="dialog" aria-label={active.title}>
      <Header active={active} />
      <p className="text-sm font-medium">{prompt}</p>
      <p className="mt-0.5 text-xs text-slate-400">Click the glowing points on the object, or tick them here.</p>
      <ul className="mt-3 space-y-1.5">
        {hotspots.map((h, i) => {
          const on = flagged.includes(h.id);
          return (
            <li key={h.id}>
              <button
                type="button"
                role="checkbox"
                aria-checked={on}
                onClick={() => EventBus.emit(EVENTS.HOTSPOT_TOGGLE, { id: h.id })}
                className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm ring-1 ${on ? "bg-red-500/15 ring-red-400" : "bg-slate-800 ring-slate-700 hover:ring-slate-500"}`}
              >
                <span aria-hidden className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${on ? "bg-red-500 text-white" : "bg-amber-400 text-slate-950"}`}>
                  {i + 1}
                </span>
                <span className="flex-1">{h.label}</span>
                {on && <span aria-hidden>🚩</span>}
              </button>
            </li>
          );
        })}
      </ul>

      <p className="mt-5 text-sm font-medium">{decision.prompt}</p>
      <ul className="mt-2 space-y-1.5" role="radiogroup">
        {decision.options.map((o) => (
          <li key={o.id}>
            <button
              type="button"
              role="radio"
              aria-checked={decisionId === o.id}
              onClick={() => setDecisionId(o.id)}
              className={`w-full rounded-lg px-3 py-2 text-left text-sm ring-1 ${decisionId === o.id ? "bg-sky-500/15 ring-sky-400" : "bg-slate-800 ring-slate-700 hover:ring-slate-500"}`}
            >
              {o.text}
            </button>
          </li>
        ))}
      </ul>
      <ErrorLine />
      <PrimaryButton disabled={!decisionId || sending} onClick={() => respond({ flagged, decisionId })}>
        {sending ? "Checking…" : `Confirm (${flagged.length} flagged)`}
      </PrimaryButton>
    </div>
  );
}
