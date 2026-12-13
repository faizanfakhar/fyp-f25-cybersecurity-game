// ============================================================
// WorldFeedback.jsx — small overlays driven by the world store:
//   InteractPrompt  "E  Inspect laptop" for the nearest object
//                   (a tap button on touch screens)
//   Toast           short messages ("Mail Centre is locked")
//   SceneFade       black fade during door transitions
// ============================================================

import { useEffect } from "react";
import { useWorldStore } from "../store/worldStore";
import { useSessionStore, SESSION_STATUS } from "../store/sessionStore";
import { PHASE, FADE_MS } from "../systems/transitions";

const TOAST_MS = 3800;
const isTouch = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;

export function InteractPrompt({ onTap }) {
  const prompt = useWorldStore((s) => s.prompt);
  const playing = useSessionStore((s) => s.status === SESSION_STATUS.PLAYING);
  if (!prompt || !playing) return null;
  return (
    <div className="absolute bottom-24 left-1/2 -translate-x-1/2">
      {isTouch ? (
        <button
          onClick={onTap}
          className="pointer-events-auto rounded-full bg-sky-500 px-5 py-3 font-semibold text-slate-950 shadow-xl"
        >
          {prompt.text}
        </button>
      ) : (
        <div className="flex items-center gap-2 rounded-full bg-slate-950/75 px-4 py-2 text-sm text-white shadow-xl">
          <kbd className="rounded-md bg-white px-2 py-0.5 font-bold text-slate-900">E</kbd>
          <span>{prompt.text}</span>
        </div>
      )}
    </div>
  );
}

export function Toast() {
  const toast = useWorldStore((s) => s.toast);
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => useWorldStore.getState().clearToast(toast.id), TOAST_MS);
    return () => clearTimeout(t);
  }, [toast]);
  if (!toast) return null;
  return (
    <div className="absolute bottom-40 left-1/2 w-max max-w-[min(90vw,520px)] -translate-x-1/2 rounded-xl bg-slate-900/90 px-4 py-2.5 text-center text-sm text-slate-100 shadow-xl ring-1 ring-slate-700" role="status">
      {toast.text}
    </div>
  );
}

export function SceneFade() {
  const phase = useWorldStore((s) => s.transition.phase);
  const dark = phase === PHASE.FADING_OUT;
  return (
    <div
      aria-hidden
      className="absolute inset-0 bg-slate-950"
      style={{
        opacity: dark ? 1 : 0,
        transition: `opacity ${FADE_MS}ms ease`,
      }}
    />
  );
}
