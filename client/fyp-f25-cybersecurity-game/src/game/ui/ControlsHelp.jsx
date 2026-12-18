// The controls, shown on the start card and pause menu: keyboard and
// mouse, or the on-screen controls on touch devices (Phase 9).
import { isTouchUi } from "../engine/device";

const TOUCH_CONTROLS = [
  ["Left thumb", "Move (push far to run)"],
  ["Right thumb", "Drag to look around"],
  ["Blue button", "Inspect, talk or use"],
  ["⤒", "Jump"],
  ["📱", "Phone"],
  ["❚❚", "Pause"],
];

const KEYBOARD_CONTROLS = [
  ["W A S D", "Move"],
  ["Mouse", "Look around"],
  ["Shift", "Run"],
  ["Space", "Jump"],
  ["E", "Interact"],
  ["P", "Phone"],
  ["Esc", "Pause / free the mouse"],
];

export default function ControlsHelp({ compact = false }) {
  const CONTROLS = isTouchUi() ? TOUCH_CONTROLS : KEYBOARD_CONTROLS;
  return (
    <ul className={compact ? "space-y-1 text-xs" : "space-y-2 text-sm"}>
      {CONTROLS.map(([key, action]) => (
        <li key={key} className="flex items-center justify-between gap-6">
          <kbd className="rounded-md border border-slate-600 bg-slate-800 px-2 py-0.5 font-mono text-slate-100">
            {key}
          </kbd>
          <span className="text-slate-300">{action}</span>
        </li>
      ))}
    </ul>
  );
}
