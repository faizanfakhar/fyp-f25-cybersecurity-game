// The controls, shown on the start card and pause menu: keyboard and
// mouse, or the on-screen controls on touch devices (Phase 9).
import { isTouchUi } from "../engine/device";
import { useSettingsStore } from "../store/settingsStore";
import { keyLabel, DEFAULT_KEYS } from "../player/keyBindings";

const TOUCH_CONTROLS = [
  ["Left thumb", "Move (push far to run)"],
  ["Right thumb", "Drag to look around"],
  ["Blue button", "Inspect, talk or use"],
  ["⤒", "Jump"],
  ["📱", "Phone"],
  ["❚❚", "Pause"],
];

/** The keyboard list follows the player's bindings (Settings → Controls). */
const keyboardControls = (keys) => {
  const k = (a) => keyLabel(keys?.[a] ?? DEFAULT_KEYS[a]);
  return [
    [[k("forward"), k("left"), k("back"), k("right")].join(" "), "Move (arrows work too)"],
    ["Mouse", "Look around"],
    [k("run"), "Run"],
    [k("jump"), "Jump"],
    [k("interact"), "Interact"],
    [k("phone"), "Phone"],
    ["Esc", "Pause / free the mouse"],
    ["Tab", "Move between buttons in menus"],
  ];
};

export default function ControlsHelp({ compact = false }) {
  const keys = useSettingsStore((s) => s.keys);
  const CONTROLS = isTouchUi() ? TOUCH_CONTROLS : keyboardControls(keys);
  return (
    // Short landscape screens (phones): two columns, so the start card
    // fits without scrolling.
    <ul className={`grid gap-x-6 [@media(max-height:480px)]:grid-cols-2 ${compact ? "gap-y-1 text-xs" : "gap-y-2 text-sm [@media(max-height:480px)]:gap-y-1.5"}`}>
      {CONTROLS.map(([key, action]) => (
        <li key={key} className="flex items-center justify-between gap-3">
          <kbd className="rounded-md border border-slate-600 bg-slate-800 px-2 py-0.5 font-mono text-slate-100">
            {key}
          </kbd>
          <span className="text-slate-300">{action}</span>
        </li>
      ))}
    </ul>
  );
}
