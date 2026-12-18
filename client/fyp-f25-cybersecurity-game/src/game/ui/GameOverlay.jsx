// ============================================================
// GameOverlay.jsx — React layer above the game canvas: HUD,
// phone, interaction prompt, toasts, scene fade, start card,
// pause menu (resume, settings, controls, quit), error panel and
// (dev only) the FPS counter.
// ============================================================

import { useEffect, useState } from "react";
import { useTutorialStore } from "../store/tutorialStore";
import { IntroOverlay, TutorialCoach, SkipTutorialButton } from "./Tutorial";
import { startIntro } from "./tutorialActions";
import { useNavigate } from "react-router-dom";
import EventBus from "../engine/EventBus";
import { EVENTS } from "../engine/events";
import { useSessionStore, SESSION_STATUS } from "../store/sessionStore";
import { useSettingsStore, QUALITY_SETTINGS } from "../store/settingsStore";
import { useWorldStore } from "../store/worldStore";
import { LOCATIONS } from "../scenes/cityLayout";
import ControlsHelp from "./ControlsHelp";
import FpsCounter from "./FpsCounter";
import Hud from "./Hud";
import Phone from "./Phone";
import { InteractPrompt, Toast, SceneFade } from "./WorldFeedback";
import EncounterOverlay from "./encounter/EncounterOverlay";
import ShopOverlay from "./ShopOverlay";
import FinalTimer from "./FinalTimer";
import { useEncounterStore } from "../store/encounterStore";
import EndingOverlay from "./ending/EndingOverlay";
import TouchControls from "./TouchControls";
import { isTouchUi, IS_NATIVE_APP } from "../engine/device";
import { exitToApp } from "../systems/nativeApp";

const TOUCH = isTouchUi();
// The frame counter: dev builds, or ?fps=1 for measuring a production build.
const SHOW_FPS =
  import.meta.env.DEV || (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("fps") === "1");

/** True while a Phaser mini-game covers the screen (launch → result). */
function useMiniGameOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const offs = [
      EventBus.on(EVENTS.MINIGAME_LAUNCH, () => setOpen(true)),
      EventBus.on(EVENTS.MINIGAME_RESULT, () => setOpen(false)),
      EventBus.on(EVENTS.MINIGAME_ABORT, () => setOpen(false)),
    ];
    return () => offs.forEach((off) => off());
  }, []);
  return open;
}

function Panel({ children }) {
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-slate-950/70">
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
  const volume = useSettingsStore((s) => s.volume);
  const { setQuality, setMouseSensitivity, setInvertY, setVolume } = useSettingsStore.getState();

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
        <span className="text-slate-300">Volume</span>
        <input
          type="range"
          min="0"
          max="1"
          step="0.05"
          value={volume}
          onChange={(e) => setVolume(e.target.value)}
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

/**
 * Dev builds only: open every door to test interiors. Client-side only:
 * the server still refuses encounters in locations it has not unlocked.
 */
function DevUnlock() {
  const all = LOCATIONS.map((l) => l.id);
  const unlocked = useWorldStore((s) => s.unlocked);
  const everything = all.every((id) => unlocked.includes(id));
  return (
    <button
      onClick={() => useWorldStore.getState().setUnlocked(everything ? ["home", "street"] : all)}
      className="mt-1 w-full py-1 text-xs text-amber-400/80 hover:text-amber-300"
    >
      [dev] {everything ? "Re-lock locations" : "Unlock all locations"}
    </button>
  );
}

export default function GameOverlay() {
  const status = useSessionStore((s) => s.status);
  const error = useSessionStore((s) => s.error);
  const inWorld = [SESSION_STATUS.PLAYING, SESSION_STATUS.PAUSED, SESSION_STATUS.PHONE, SESSION_STATUS.ENCOUNTER].includes(status);
  const navigate = useNavigate();
  // The HUD and phone would cover a mini-game's cards on a phone screen.
  const gameOpen = useMiniGameOpen();
  // The ending (cutscene, results, credits) covers the HUD and phone too.
  const ending = useEncounterStore((s) => s.ending);
  const covered = gameOpen || ending;

  // Must run inside the click so the browser accepts requestPointerLock().
  const play = () => EventBus.emit(EVENTS.RESUME_REQUEST);
  // A new player's first click starts the intro instead (systems/tutorial.js).
  const wantsIntro = useTutorialStore((s) => s.wanted && s.intro === "off");
  // In the Expo app, "quit" closes the game screen instead.
  const quit = () => (IS_NATIVE_APP ? exitToApp() : navigate("/dashboard"));

  return (
    <div className="pointer-events-none absolute inset-0 select-none">
      {SHOW_FPS && <FpsCounter shifted={TOUCH} />}

      <SceneFade />
      {inWorld && !covered && <Hud />}
      {TOUCH && status === SESSION_STATUS.PLAYING && !covered && <TouchControls />}
      {!TOUCH && status === SESSION_STATUS.PLAYING && (
        <div className="absolute bottom-3 left-3 rounded-md bg-black/45 px-3 py-1.5 text-xs text-slate-200">
          WASD move · Shift run · Space jump · E interact · P phone · Esc pause
        </div>
      )}
      <InteractPrompt onTap={() => EventBus.emit(EVENTS.INTERACT_REQUEST)} />
      <Toast />
      <TutorialCoach />
      <IntroOverlay />
      {!covered && <Phone />}
      {inWorld && <EncounterOverlay />}
      {inWorld && <ShopOverlay />}
      {inWorld && <FinalTimer />}
      {inWorld && <EndingOverlay />}

      {status === SESSION_STATUS.READY && (
        <div className="pointer-events-auto">
          <Panel>
            <h1 className="text-2xl font-bold">CyberCity</h1>
            <p className="mt-1 text-sm text-slate-400">Explore the street and step on a glowing door pad to go inside.</p>
            <div className="my-5">
              <ControlsHelp />
            </div>
            <button
              onClick={wantsIntro ? startIntro : play}
              autoFocus
              className="w-full rounded-lg bg-sky-500 py-2.5 font-semibold text-slate-950 hover:bg-sky-400"
            >
              {wantsIntro ? "Start" : TOUCH ? "Tap to play" : "Click to play"}
            </button>
            <button onClick={quit} className="mt-2 w-full py-2 text-sm text-slate-400 hover:text-slate-200">
              {IS_NATIVE_APP ? "Back to the app" : "Back to dashboard"}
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
              {IS_NATIVE_APP ? "Quit to the app" : "Quit to dashboard"}
            </button>
            <SkipTutorialButton />
            {import.meta.env.DEV && <DevUnlock />}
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
