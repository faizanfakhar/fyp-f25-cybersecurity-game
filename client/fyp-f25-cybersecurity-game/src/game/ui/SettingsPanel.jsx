// ============================================================
// SettingsPanel.jsx — every player setting, in four tabs:
//   Graphics · Audio · Accessibility · Controls (remappable keys)
// Used by the pause menu and the profile page. Fully keyboard
// operable: arrow keys move between tabs, Tab between controls.
// Changes save locally at once and to the profile shortly after
// (services/settingsSync.js).
// ============================================================

import { useEffect, useRef, useState } from "react";
import { useSettingsStore, QUALITY_SETTINGS, TEXT_SIZES } from "../store/settingsStore";
import { ACTIONS, keyLabel } from "../player/keyBindings";

const TABS = [
  ["graphics", "Graphics"],
  ["audio", "Audio"],
  ["access", "Accessibility"],
  ["controls", "Controls"],
];

const row = "flex items-center justify-between gap-4";
const label = "text-slate-300";
const select = "rounded-md border border-slate-600 bg-slate-800 px-2 py-1 capitalize";

function Slider({ id, text, value, min = 0, max = 1, step = 0.05, onChange, format = (v) => `${Math.round(v * 100)}%` }) {
  return (
    <div className={row}>
      <label htmlFor={id} className={label}>
        {text}
      </label>
      <span className="flex items-center gap-2">
        <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(e.target.value)} className="w-28 accent-sky-400" />
        <span className="w-10 text-right text-xs tabular-nums text-slate-400">{format(Number(value))}</span>
      </span>
    </div>
  );
}

function Toggle({ id, text, hint, checked, onChange }) {
  return (
    <div>
      <div className={row}>
        <label htmlFor={id} className={label}>
          {text}
        </label>
        <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 accent-sky-400" />
      </div>
      {hint && <p className="mt-0.5 text-[11px] text-slate-500">{hint}</p>}
    </div>
  );
}

function KeyRow({ action, text, code, waiting, onStart }) {
  return (
    <div className={row}>
      <span className={label}>{text}</span>
      <button
        type="button"
        onClick={() => onStart(action)}
        aria-label={`${text}: ${keyLabel(code)}. Press to change.`}
        className={`min-w-24 rounded-md border px-2 py-1 font-mono text-xs ${waiting ? "border-amber-400 bg-amber-400/10 text-amber-200" : "border-slate-600 bg-slate-800 text-slate-100 hover:border-slate-400"}`}
      >
        {waiting ? "Press a key…" : keyLabel(code)}
      </button>
    </div>
  );
}

function ControlsTab() {
  const keys = useSettingsStore((s) => s.keys);
  const sensitivity = useSettingsStore((s) => s.mouseSensitivity);
  const invertY = useSettingsStore((s) => s.invertY);
  const { bindKey, resetKeys, setMouseSensitivity, setInvertY } = useSettingsStore.getState();
  const [waiting, setWaiting] = useState(null);
  const [note, setNote] = useState("");

  // Listen for the next key while waiting; Esc cancels.
  useEffect(() => {
    if (!waiting) return undefined;
    const onKey = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === "Escape") {
        setWaiting(null);
        setNote("Cancelled.");
        return;
      }
      const out = bindKey(waiting, e.code);
      if (out.error) setNote(out.error);
      else setNote(out.swappedWith ? `Swapped with “${ACTIONS.find(([a]) => a === out.swappedWith)[1]}”.` : `Set to ${keyLabel(e.code)}.`);
      setWaiting(null);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [waiting, bindKey]);

  return (
    <div className="space-y-2.5">
      {ACTIONS.map(([action, text]) => (
        <KeyRow key={action} action={action} text={text} code={keys[action]} waiting={waiting === action} onStart={(a) => { setNote(""); setWaiting(a); }} />
      ))}
      <p className="min-h-4 text-[11px] text-slate-400" aria-live="polite">
        {note || "Arrow keys and right Shift always work too. Esc always pauses."}
      </p>
      <button type="button" onClick={() => { resetKeys(); setNote("Default keys restored."); }} className="text-xs text-sky-300 hover:text-sky-200">
        Restore default keys
      </button>
      <div className="space-y-2.5 border-t border-slate-700 pt-3">
        <Slider id="set-sens" text="Mouse sensitivity" value={sensitivity} min={0.2} max={3} step={0.1} onChange={setMouseSensitivity} format={(v) => `${v.toFixed(1)}×`} />
        <Toggle id="set-invert" text="Invert look up/down" checked={invertY} onChange={setInvertY} />
      </div>
    </div>
  );
}

export default function SettingsPanel() {
  const [tab, setTab] = useState("graphics");
  const tabRefs = useRef({});
  const s = useSettingsStore();

  const onTabKey = (e) => {
    const i = TABS.findIndex(([id]) => id === tab);
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = TABS[(i + step + TABS.length) % TABS.length][0];
    setTab(next);
    tabRefs.current[next]?.focus();
  };

  return (
    <div className="text-sm">
      <div role="tablist" aria-label="Settings" className="mb-3 flex gap-1 rounded-lg bg-slate-800/70 p-1" onKeyDown={onTabKey}>
        {TABS.map(([id, text]) => (
          <button
            key={id}
            ref={(el) => (tabRefs.current[id] = el)}
            role="tab"
            id={`tab-${id}`}
            aria-selected={tab === id}
            aria-controls={`panel-${id}`}
            tabIndex={tab === id ? 0 : -1}
            onClick={() => setTab(id)}
            className={`flex-1 rounded-md px-2 py-1 text-xs font-medium ${tab === id ? "bg-slate-600 text-white" : "text-slate-400 hover:text-slate-200"}`}
          >
            {text}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="space-y-3">
        {tab === "graphics" && (
          <div className={row}>
            <label htmlFor="set-quality" className={label}>
              Graphics quality
            </label>
            <select id="set-quality" value={s.quality} onChange={(e) => s.setQuality(e.target.value)} className={select}>
              {QUALITY_SETTINGS.map((q) => (
                <option key={q} value={q}>
                  {q}
                </option>
              ))}
            </select>
          </div>
        )}

        {tab === "audio" && (
          <>
            <Slider id="set-volume" text="Master volume" value={s.volume} onChange={s.setVolume} />
            <Slider id="set-music" text="Music" value={s.musicVolume} onChange={s.setMusicVolume} />
            <Slider id="set-sfx" text="Effects and ambience" value={s.sfxVolume} onChange={s.setSfxVolume} />
          </>
        )}

        {tab === "access" && (
          <>
            <Toggle id="set-subs" text="Subtitles" hint="Captions for voices and sound cues." checked={s.subtitles} onChange={s.setSubtitles} />
            <Toggle id="set-colour" text="Colour-safe palette" hint="Greens become blue and reds become orange." checked={s.colourSafe} onChange={s.setColourSafe} />
            <Toggle id="set-motion" text="Reduce motion" hint="No camera shake, flashing or typing effects." checked={s.reducedMotion} onChange={s.setReducedMotion} />
            <div className={row}>
              <label htmlFor="set-text" className={label}>
                Text size
              </label>
              <select id="set-text" value={s.textSize} onChange={(e) => s.setTextSize(e.target.value)} className={select}>
                {TEXT_SIZES.map((t) => (
                  <option key={t} value={t}>
                    {{ normal: "Normal", large: "Large", xlarge: "Extra large" }[t]}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}

        {tab === "controls" && <ControlsTab />}
      </div>
    </div>
  );
}
