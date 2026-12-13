// ============================================================
// GameOverlay.jsx — React layer above the game canvas for the
// Phase 1 states: start card, pause panel, error, controls hint
// and (dev only) the FPS counter. The full HUD, phone and pause
// menu arrive in Phase 2.
// ============================================================

import { useNavigate } from "react-router-dom";
import EventBus from "../engine/EventBus";
import { EVENTS } from "../engine/events";
import { useSessionStore, SESSION_STATUS } from "../store/sessionStore";
import { useSettingsStore, QUALITY_SETTINGS } from "../store/settingsStore";
import ControlsHelp from "./ControlsHelp";
import FpsCounter from "./FpsCounter";

function Panel({ children }) {
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-slate-950/55 backdrop-blur-[2px]">
      <div className="w-[min(92vw,380px)] rounded-2xl border border-slate-700 bg-slate-900/95 p-6 text-slate-100 shadow-2xl">
        {children}
      </div>
    </div>
  );
}

function SettingsQuick() {
  const quality = useSettingsStore((s) => s.quality);
  const sensitivity = useSettingsStore((s) => s.mouseSensitivity);
  const invertY = useSettingsStore((s) => s.invertY);
  const { setQuality, setMouseSensitivity, setInvertY } = useSettingsStore.getState();

  return (
    <div className="space-y-3 text-sm">
      <label className="flex items-center justify-between gap-4">
        <span className="text-slate-300">Graphics quality</span>
        <select
          value={quality}
          onChange={(e) => setQuality(e.target.value)}
          className="rounded-md border border-slate-600 bg-slate-800 px-2 py-1 capitalize"
        >
          {QUALITY_SETTINGS.map((q) => (
            <option key={q} value={q}>
              {q}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center justify-between gap-4">
        <span className="text-slate-300">Mouse sensitivity</span>
        <input
          type="range"
          min="0.2"
          max="3"
          step="0.1"
          value={sensitivity}
          onChange={(e) => setMouseSensitivity(e.target.value)}
          className="w-32 accent-sky-400"
        />
      </label>
      <label className="flex items-center justify-between gap-4">
        <span className="text-slate-300">Invert Y</span>
        <input
          type="checkbox"
          checked={invertY}
          onChange={(e) => setInvertY(e.target.checked)}
          className="h-4 w-4 accent-sky-400"
        />
      </label>
    </div>
  );
}

export default function GameOverlay() {
  const status = useSessionStore((s) => s.status);
  const error = useSessionStore((s) => s.error);
  const navigate = useNavigate();

  // Must run inside the click so the browser accepts requestPointerLock().
  const play = () => EventBus.emit(EVENTS.RESUME_REQUEST);
  const quit = () => navigate("/dashboard");

  return (
    <div className="pointer-events-none absolute inset-0 select-none">
      {import.meta.env.DEV && <FpsCounter />}

      {status === SESSION_STATUS.PLAYING && (
        <div className="absolute bottom-3 left-3 rounded-md bg-black/45 px-3 py-1.5 text-xs text-slate-200">
          WASD move · Shift run · Space jump · Esc pause
        </div>
      )}

      {status === SESSION_STATUS.READY && (
        <div className="pointer-events-auto">
          <Panel>
            <h1 className="text-2xl font-bold">CyberCity</h1>
            <p className="mt-1 text-sm text-slate-400">Phase 1 preview: walk the street.</p>
            <div className="my-5">
              <ControlsHelp />
            </div>
            <button
              onClick={play}
              autoFocus
              className="w-full rounded-lg bg-sky-500 py-2.5 font-semibold text-slate-950 hover:bg-sky-400"
            >
              Click to play
            </button>
            <button onClick={quit} className="mt-2 w-full py-2 text-sm text-slate-400 hover:text-slate-200">
              Back to dashboard
            </button>
          </Panel>
        </div>
      )}

      {status === SESSION_STATUS.PAUSED && (
        <div className="pointer-events-auto">
          <Panel>
            <h2 className="text-xl font-bold">Paused</h2>
            <div className="mt-4 space-y-5">
              <SettingsQuick />
              <div className="border-t border-slate-700 pt-4">
                <ControlsHelp compact />
              </div>
            </div>
            <button
              onClick={play}
              autoFocus
              className="mt-5 w-full rounded-lg bg-sky-500 py-2.5 font-semibold text-slate-950 hover:bg-sky-400"
            >
              Resume
            </button>
            <button onClick={quit} className="mt-2 w-full py-2 text-sm text-slate-400 hover:text-slate-200">
              Quit to dashboard
            </button>
          </Panel>
        </div>
      )}

      {status === SESSION_STATUS.ERROR && (
        <div className="pointer-events-auto">
          <Panel>
            <h2 className="text-xl font-bold text-red-400">The game could not start</h2>
            <p className="mt-2 text-sm text-slate-300">{error}</p>
            <p className="mt-2 text-xs text-slate-500">CyberCity needs WebGL and WebAssembly. Try a recent Chrome, Edge or Firefox.</p>
            <button
              onClick={() => window.location.reload()}
              className="mt-5 w-full rounded-lg bg-sky-500 py-2.5 font-semibold text-slate-950"
            >
              Retry
            </button>
            <button onClick={quit} className="mt-2 w-full py-2 text-sm text-slate-400">
              Back to dashboard
            </button>
          </Panel>
        </div>
      )}
    </div>
  );
}
