// ============================================================
// DecisionPanel.jsx — Decision (D) defence: pick one option, or
// every option you would take when select is "many".
// ============================================================

import { useState } from "react";
import { Card, Header, Artefact, ErrorLine, PrimaryButton } from "./common";
import { respond, useSending } from "./actions";
import { decisionBody, screenView, presetPicks } from "../../systems/scenarioRuntime";
import { useEncounterStore } from "../../store/encounterStore";
import { VIEWERS } from "../../viewers";

/** A terminal or PC screen (the camera frames the object meanwhile). */
export function Screen({ screen }) {
  const s = screenView(screen);
  const Viewer = s && VIEWERS[s.kind];
  if (!Viewer) return null;
  return (
    <div className="mb-4 max-h-[46vh] overflow-y-auto rounded-xl ring-1 ring-slate-700" aria-label="Screen">
      <Viewer view={s.view} />
    </div>
  );
}

export default function DecisionPanel({ active }) {
  const { prompt, artefact, screen, select, options } = active.defence;
  const preset = useEncounterStore((s) => s.preset);
  const [picked, setPicked] = useState(() => presetPicks(options, preset));
  const sending = useSending();
  const many = select === "many";

  const toggle = (id) =>
    setPicked((p) => (many ? (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]) : [id]));
  const body = decisionBody(select, picked);

  return (
    <Card label={active.title} wide={Boolean(screen)}>
      <Header active={active} />
      <Screen screen={screen} />
      <Artefact artefact={artefact} />
      <p className="text-sm font-medium">{prompt}</p>
      {many && <p className="mt-0.5 text-xs text-slate-400">Select all that apply.</p>}
      <ul className="mt-3 space-y-2" role={many ? "group" : "radiogroup"}>
        {options.map((o) => {
          const on = picked.includes(o.id);
          return (
            <li key={o.id}>
              <button
                type="button"
                role={many ? "checkbox" : "radio"}
                aria-checked={on}
                onClick={() => toggle(o.id)}
                className={`flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left text-sm ring-1 transition ${
                  on ? "bg-sky-500/15 ring-sky-400" : "bg-slate-800 ring-slate-700 hover:ring-slate-500"
                }`}
              >
                <span className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center border ${many ? "rounded" : "rounded-full"} ${on ? "border-sky-400 bg-sky-400 text-slate-950" : "border-slate-500"}`}>
                  {on && <span className="text-[10px] font-bold">✓</span>}
                </span>
                <span>{o.text}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <ErrorLine />
      <PrimaryButton disabled={!body || sending} onClick={() => respond(body)}>
        {sending ? "Checking…" : "Confirm"}
      </PrimaryButton>
    </Card>
  );
}
