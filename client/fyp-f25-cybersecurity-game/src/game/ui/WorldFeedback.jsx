// ============================================================
// WorldFeedback.jsx — small overlays driven by the world store:
//   InteractPrompt  "E  Inspect laptop" for the nearest object
//                   (touch screens use TouchControls' action button)
//   Toast           short messages ("Mail Centre is locked")
//   SceneFade       black fade during door transitions
// ============================================================

import { useEffect } from "react";
import { useWorldStore } from "../store/worldStore";
import { useSessionStore, SESSION_STATUS } from "../store/sessionStore";
import { PHASE, FADE_MS } from "../systems/transitions";
import { isTouchUi } from "../engine/device";
import { useKeyLabel } from "./useKeys";
import { TipLine } from "./LoadingCard";

const TOAST_MS = 3800;

export function InteractPrompt({ onTap }) {
  const prompt = useWorldStore((s) => s.prompt);
  const playing = useSessionStore((s) => s.status === SESSION_STATUS.PLAYING);
  const key = useKeyLabel("interact");
  // On touch screens the action button shows the prompt (TouchControls).
  if (!prompt || !playing || isTouchUi()) return null;
  return (
    <div className="absolute bottom-24 left-1/2 -translate-x-1/2">
      <button
        type="button"
        onClick={onTap}
        className="pointer-events-auto flex items-center gap-2 rounded-full bg-slate-950/75 px-4 py-2 text-sm text-white shadow-xl"
      >
        <kbd className="rounded-md bg-white px-2 py-0.5 font-bold text-slate-900">{key}</kbd>
        <span>{prompt.text}</span>
      </button>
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
      aria-hidden={!dark}
      className="absolute inset-0 flex items-center justify-center bg-slate-950"
      style={{
        opacity: dark ? 1 : 0,
        transition: `opacity ${FADE_MS}ms ease`,
      }}
    >
      {/* A tip while the interior loads (Phase 10). */}
      {dark && <TipLine />}
    </div>
  );
}
