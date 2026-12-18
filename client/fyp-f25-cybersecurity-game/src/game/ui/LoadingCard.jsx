// ============================================================
// LoadingCard.jsx — the game's loading screen (Phase 10): the
// boot progress and a new safety tip every 6 s (no rotation under
// reduced motion: the tip changes only with the "Next tip" button).
// TipLine is the short version shown during the door fade.
// ============================================================

import { useEffect, useState } from "react";
import { useSessionStore } from "../store/sessionStore";
import { useSettingsStore } from "../store/settingsStore";
import { tipAt, randomTipIndex } from "./loadingTips";

const ROTATE_MS = 6000;

function useTip() {
  const [i, setI] = useState(randomTipIndex);
  const calm = useSettingsStore((s) => s.reducedMotion);
  useEffect(() => {
    if (calm) return undefined;
    const id = setInterval(() => setI((n) => n + 1), ROTATE_MS);
    return () => clearInterval(id);
  }, [calm]);
  return [tipAt(i), () => setI((n) => n + 1)];
}

export default function LoadingCard() {
  const progress = useSessionStore((s) => s.loadProgress);
  const [tip, next] = useTip();
  return (
    <div className="pointer-events-auto absolute inset-0 flex items-center justify-center bg-[#0b1220]" role="status" aria-live="polite">
      <div className="w-[min(90vw,440px)] text-center text-slate-200">
        <h1 className="text-2xl font-bold">CyberCity</h1>
        <div className="mx-auto mt-5 h-2 w-full overflow-hidden rounded-full bg-slate-800" role="progressbar" aria-label="Loading" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
          <div className="h-full bg-sky-400 transition-[width] duration-300" style={{ width: `${Math.max(2, progress * 100)}%` }} />
        </div>
        <p className="mt-2 text-xs tabular-nums text-slate-500">Loading the city… {Math.round(progress * 100)}%</p>
        <div className="mt-8 rounded-xl border border-slate-700 bg-slate-900/80 p-4 text-left">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-amber-300">Safety tip</p>
          <p className="mt-1 text-sm leading-relaxed">{tip}</p>
          <button type="button" onClick={next} className="mt-2 text-xs text-sky-300 hover:text-sky-200">
            Next tip
          </button>
        </div>
      </div>
    </div>
  );
}

/** One tip, picked when the fade starts. */
export function TipLine() {
  const [tip] = useState(() => tipAt(randomTipIndex()));
  return <p className="max-w-[min(90vw,520px)] text-center text-sm text-slate-300">💡 {tip}</p>;
}
