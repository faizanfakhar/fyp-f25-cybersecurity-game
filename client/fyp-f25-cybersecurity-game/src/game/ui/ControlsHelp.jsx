// Keyboard and mouse controls, shown on the start card and pause menu.
const CONTROLS = [
  ["W A S D", "Move"],
  ["Mouse", "Look around"],
  ["Shift", "Run"],
  ["Space", "Jump"],
  ["E", "Interact"],
  ["P", "Phone"],
  ["Esc", "Pause / free the mouse"],
];

export default function ControlsHelp({ compact = false }) {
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
