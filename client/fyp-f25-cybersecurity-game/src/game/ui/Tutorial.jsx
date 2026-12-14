// ============================================================
// Tutorial.jsx — the new-player intro and the tutorial coach
// (rules in systems/tutorial.js, state in tutorialStore).
//   IntroOverlay   letterboxed captions while CityScene pans the
//                  camera; Skip, then "Start playing" (a click, so
//                  the browser accepts the pointer lock)
//   TutorialCoach  one card per step; it listens to the game and
//                  moves on by itself. Skip from the pause menu.
// ============================================================

import { useEffect, useRef } from "react";
import EventBus from "../engine/EventBus";
import { EVENTS } from "../engine/events";
import { useTutorialStore } from "../store/tutorialStore";
import { usePlayerStore } from "../store/playerStore";
import { useEncounterStore, ENCOUNTER_PHASE } from "../store/encounterStore";
import { useSessionStore, SESSION_STATUS } from "../store/sessionStore";
import { beginPlaying } from "./tutorialActions";
import { useWorldStore } from "../store/worldStore";
import { INTRO_CAPTIONS, CAPTION_MS, STEPS } from "../systems/tutorial";

export function IntroOverlay() {
  const intro = useTutorialStore((s) => s.intro);
  const caption = useTutorialStore((s) => s.caption);
  const last = INTRO_CAPTIONS.length - 1;
  const finished = caption > last;

  useEffect(() => {
    if (intro !== "playing" || finished) return undefined;
    const id = setTimeout(() => {
      const next = caption + 1;
      useTutorialStore.getState().setCaption(next);
      if (next <= last) EventBus.emit(EVENTS.INTRO_SHOT, { index: next });
    }, CAPTION_MS);
    return () => clearTimeout(id);
  }, [intro, caption, finished, last]);

  if (intro !== "playing") return null;
  return (
    <div className="pointer-events-auto absolute inset-0 flex flex-col justify-between">
      <div className="h-[12vh] bg-black" />
      <div className="flex flex-1 items-end justify-center pb-6">
        {finished ? (
          <button
            onClick={beginPlaying}
            autoFocus
            className="rounded-xl bg-sky-500 px-8 py-3 text-lg font-semibold text-slate-950 shadow-xl hover:bg-sky-400"
          >
            Start playing
          </button>
        ) : (
          <p key={caption} className="intro-caption max-w-2xl rounded-xl bg-black/60 px-6 py-4 text-center text-lg leading-relaxed text-slate-100 sm:text-xl">
            {INTRO_CAPTIONS[caption]}
          </p>
        )}
      </div>
      <div className="flex h-[12vh] items-center justify-end bg-black px-6">
        {!finished && (
          <button
            onClick={() => {
              useTutorialStore.getState().setCaption(last + 1);
              EventBus.emit(EVENTS.INTRO_SHOT, { index: last });
            }}
            className="rounded-md px-3 py-1.5 text-sm text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            Skip intro ›
          </button>
        )}
      </div>
    </div>
  );
}

/** Feeds game events to the tutorial while it runs. */
function useTutorialEvents(running) {
  const origin = useRef(null);
  useEffect(() => {
    if (!running) return undefined;
    const observe = (event) => useTutorialStore.getState().observe(event);
    origin.current = null;
    const unsubs = [
      usePlayerStore.subscribe((s) => {
        const p = s.position;
        if (!origin.current) origin.current = { ...p };
        observe({ type: "moved", distance: Math.hypot(p.x - origin.current.x, p.z - origin.current.z) });
      }),
      EventBus.on(EVENTS.LOCATION_CHANGED, ({ id }) => observe({ type: "location", id })),
      EventBus.on(EVENTS.INTERACT, () => observe({ type: "interact" })),
      EventBus.on(EVENTS.PHONE_OPENED, () => observe({ type: "phone" })),
      useEncounterStore.subscribe((s, prev) => {
        // Counted when the debrief closes, so the closing toast is seen.
        if (prev.phase === ENCOUNTER_PHASE.DEBRIEF && s.phase !== ENCOUNTER_PHASE.DEBRIEF) observe({ type: "encounter-done" });
      }),
    ];
    // Already home (e.g. the player walked in during the intro)?
    if (usePlayerStore.getState().location === "home") observe({ type: "location", id: "home" });
    return () => unsubs.forEach((u) => u());
  }, [running]);
}

export function TutorialCoach() {
  const step = useTutorialStore((s) => s.step);
  const finished = useTutorialStore((s) => s.finished);
  const status = useSessionStore((s) => s.status);
  useTutorialEvents(step !== null);

  useEffect(() => {
    if (finished) useWorldStore.getState().showToast("Tutorial complete! Every place in CyberCity hides attacks: explore and stay sharp.");
  }, [finished]);

  if (step === null || status !== SESSION_STATUS.PLAYING) return null;
  const s = STEPS[step];
  return (
    <div className="absolute left-3 top-32 w-72 rounded-xl border border-sky-500/40 bg-slate-900/90 p-3.5 text-slate-100 shadow-lg">
      <div className="flex items-center justify-between text-xs text-sky-300">
        <span className="font-semibold uppercase tracking-wide">Tutorial · {s.title}</span>
        <span>
          {step + 1} / {STEPS.length}
        </span>
      </div>
      <p className="mt-1.5 text-sm leading-snug">{s.text}</p>
      <p className="mt-2 text-[11px] text-slate-400">Esc → Skip tutorial</p>
    </div>
  );
}

/** Pause-menu button while the tutorial runs. */
export function SkipTutorialButton() {
  const running = useTutorialStore((s) => s.step !== null);
  if (!running) return null;
  return (
    <button onClick={() => useTutorialStore.getState().skip()} className="mt-2 w-full py-2 text-sm text-slate-400 hover:text-slate-200">
      Skip tutorial
    </button>
  );
}
