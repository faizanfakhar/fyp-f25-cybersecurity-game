// ============================================================
// EndingOverlay.jsx — after the final event is blocked: a short
// cutscene (captions over the slowly circling camera), the results
// screen (stars per location, meters, attacks blocked, the weakest
// attack type, time spent facing attacks) and the credits. New Game+ starts here.
// The results come from the server (GET /api/world/results).
// ============================================================

import { useEffect, useState } from "react";
import EventBus from "../../engine/EventBus";
import { EVENTS } from "../../engine/events";
import { useEncounterStore } from "../../store/encounterStore";
import { useWorldStore } from "../../store/worldStore";
import { fetchResults, startNewGamePlus } from "../../../services/apiService";
import { CAPTIONS, CREDITS, attackName, playTime, blockRate } from "./endingContent";

const rupees = (n) => `Rs ${Math.round(n).toLocaleString("en-PK")}`;
const close = () => EventBus.emit(EVENTS.ENDING_CLOSE);

function Cutscene({ onDone }) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (index >= CAPTIONS.length) {
      onDone();
      return undefined;
    }
    const t = setTimeout(() => setIndex((i) => i + 1), CAPTIONS[index][1] * 1000);
    return () => clearTimeout(t);
  }, [index, onDone]);
  if (index >= CAPTIONS.length) return null;
  return (
    <div className="pointer-events-auto absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-black/90 via-black/30 to-black/60">
      <div className="mx-auto mb-16 max-w-2xl px-6 text-center">
        <p key={index} className="animate-[fadein_0.8s_ease-out] text-xl font-medium leading-relaxed text-white drop-shadow-lg sm:text-2xl">
          {CAPTIONS[index][0]}
        </p>
        <p className="mt-6 text-xs text-slate-400">
          {index + 1} / {CAPTIONS.length}
        </p>
      </div>
      <button type="button" onClick={onDone} className="absolute right-4 top-4 rounded-lg bg-slate-900/80 px-3 py-1.5 text-sm text-slate-200 hover:bg-slate-800">
        Skip ▸
      </button>
      <style>{"@keyframes fadein { from { opacity: 0; transform: translateY(8px) } to { opacity: 1; transform: none } }"}</style>
    </div>
  );
}

function StarRow({ stars, max }) {
  return (
    <span className="tabular-nums text-amber-400" aria-label={`${stars} of ${max} stars`}>
      ★ {stars}
      <span className="text-slate-500"> / {max}</span>
    </span>
  );
}

function Results({ results, error, onCredits, onNewGamePlus, busy }) {
  if (error) return <p className="text-sm text-red-400">Could not load your results: {error}</p>;
  if (!results) return <p className="text-sm text-slate-400">Adding up your results…</p>;
  const m = results.meters ?? {};
  return (
    <>
      <p className="text-[11px] font-semibold uppercase tracking-widest text-emerald-400">CyberCity is safe{results.ngPlus ? ` · New Game+ ${results.ngPlus}` : ""}</p>
      <h2 className="mt-1 text-2xl font-bold">Your results</h2>
      <div className="mt-4 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-slate-800 p-3">
          <p className="text-2xl font-bold text-amber-400">{results.stars}</p>
          <p className="text-[11px] text-slate-400">of {results.maxStars} stars</p>
        </div>
        <div className="rounded-xl bg-slate-800 p-3">
          <p className="text-2xl font-bold text-emerald-400">{results.attacksBlocked}</p>
          <p className="text-[11px] text-slate-400">
            of {results.attacksFaced} attacks blocked ({blockRate(results.attacksBlocked, results.attacksFaced)}%)
          </p>
        </div>
        <div className="rounded-xl bg-slate-800 p-3">
          <p className="text-2xl font-bold text-sky-400">{playTime(results.playMs)}</p>
          <p className="text-[11px] text-slate-400" title="Time inside attacks, from the first sign to the verdict (walking around the city is not counted)">
            facing attacks
          </p>
        </div>
      </div>

      <h3 className="mt-5 text-xs font-semibold uppercase tracking-wider text-slate-400">Locations</h3>
      <ul className="mt-1 divide-y divide-slate-800 text-sm">
        {results.locations.map((l) => (
          <li key={l.id} className="flex items-center justify-between py-1.5">
            <span>{l.name}</span>
            <span className="flex gap-4 text-xs">
              <span className="text-slate-400">
                {l.blocked}/{l.total} cleared
              </span>
              <StarRow stars={l.stars} max={l.maxStars} />
            </span>
          </li>
        ))}
      </ul>

      <h3 className="mt-5 text-xs font-semibold uppercase tracking-wider text-slate-400">Meters at the end</h3>
      <ul className="mt-1 grid grid-cols-3 gap-2 text-center text-sm">
        <li className="rounded-lg bg-slate-800 py-2">
          <span className="block text-[11px] text-slate-400">Security</span>
          {Math.round(m.security ?? 0)}
        </li>
        <li className="rounded-lg bg-slate-800 py-2">
          <span className="block text-[11px] text-slate-400">Balance</span>
          {rupees(m.money ?? 0)}
        </li>
        <li className="rounded-lg bg-slate-800 py-2">
          <span className="block text-[11px] text-slate-400">Privacy</span>
          {Math.round(m.privacy ?? 0)}
        </li>
      </ul>

      {results.weakestType && (
        <div className="mt-5 rounded-xl bg-amber-500/10 p-3 ring-1 ring-amber-500/30">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-300">Practise next</h3>
          <p className="mt-1 text-sm">
            <strong>{attackName(results.weakestType.type)}</strong> caught you most often: you blocked {results.weakestType.blocked} of{" "}
            {results.weakestType.attempts}. Replay those locations from the map to sharpen up.
          </p>
        </div>
      )}

      <div className="mt-5 grid gap-2 sm:grid-cols-2">
        <button type="button" onClick={onCredits} className="rounded-lg bg-slate-800 py-2.5 font-semibold text-slate-100 ring-1 ring-slate-700 hover:bg-slate-700">
          Credits
        </button>
        <button type="button" disabled={busy} onClick={onNewGamePlus} className="rounded-lg bg-violet-500 py-2.5 font-semibold text-white hover:bg-violet-400 disabled:opacity-40">
          {busy ? "Starting…" : "New Game+ (Hard)"}
        </button>
      </div>
      <p className="mt-1 text-center text-[11px] text-slate-500">New Game+: every location again on Hard, Cyber Sense off. Upgrades, XP and stars stay.</p>
      <button type="button" onClick={close} className="mt-3 w-full py-2 text-sm text-slate-400 hover:text-slate-200">
        Back to the city
      </button>
    </>
  );
}

function Credits({ onBack }) {
  return (
    <>
      <div className="max-h-[60vh] space-y-5 overflow-y-auto text-center">
        {CREDITS.map(([heading, lines]) => (
          <section key={heading}>
            <h3 className="text-xs font-semibold uppercase tracking-widest text-sky-300">{heading}</h3>
            {lines.map((line) => (
              <p key={line} className="mt-1 text-sm text-slate-300">
                {line}
              </p>
            ))}
          </section>
        ))}
      </div>
      <button type="button" onClick={onBack} className="mt-5 w-full rounded-lg bg-sky-500 py-2.5 font-semibold text-slate-950 hover:bg-sky-400">
        Back to results
      </button>
    </>
  );
}

export default function EndingOverlay() {
  const ending = useEncounterStore((s) => s.ending);
  const [stage, setStage] = useState("cutscene");
  const [results, setResults] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!ending) return undefined;
    let live = true;
    setStage("cutscene");
    setResults(null);
    setError(null);
    fetchResults()
      .then((r) => live && setResults(r))
      .catch((err) => live && setError(err.message));
    return () => {
      live = false;
    };
  }, [ending]);

  if (!ending) return null;
  if (stage === "cutscene") return <Cutscene onDone={() => setStage("results")} />;

  const newGamePlus = async () => {
    setBusy(true);
    try {
      await startNewGamePlus();
      useWorldStore.getState().showToast("New Game+ started: every location is back on Hard. Head Home to begin.");
      close();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="pointer-events-auto absolute inset-0 flex items-center justify-center bg-slate-950/80 p-4">
      <div role="dialog" aria-label={stage === "credits" ? "Credits" : "Results"} className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-6 text-slate-100 shadow-2xl">
        {stage === "credits" ? (
          <Credits onBack={() => setStage("results")} />
        ) : (
          <Results results={results} error={error} busy={busy} onCredits={() => setStage("credits")} onNewGamePlus={newGamePlus} />
        )}
      </div>
    </div>
  );
}
