// ============================================================
// keyBindings.js — remappable keys (Phase 10 accessibility).
// Bindings map an action to one KeyboardEvent.code. The arrow
// keys and the right Shift always work as well, whatever the
// bindings say; Escape always pauses and cannot be bound.
// Pure functions, unit-tested; the settings store keeps the map.
// ============================================================

export const ACTIONS = Object.freeze([
  ["forward", "Move forward"],
  ["back", "Move back"],
  ["left", "Move left"],
  ["right", "Move right"],
  ["run", "Run (hold)"],
  ["jump", "Jump"],
  ["interact", "Interact / use"],
  ["phone", "Phone"],
]);

export const DEFAULT_KEYS = Object.freeze({
  forward: "KeyW",
  back: "KeyS",
  left: "KeyA",
  right: "KeyD",
  run: "ShiftLeft",
  jump: "Space",
  interact: "KeyE",
  phone: "KeyP",
});

/** Always-on alternatives, so a bad binding never leaves the player stuck. */
export const FIXED_KEYS = Object.freeze({
  ArrowUp: "forward",
  ArrowDown: "back",
  ArrowLeft: "left",
  ArrowRight: "right",
  ShiftRight: "run",
});

/** Codes that cannot be bound: pause, focus navigation, system keys. */
export const RESERVED = Object.freeze(["Escape", "Tab", "MetaLeft", "MetaRight", "ContextMenu", "F5", "F11", "F12", ...Object.keys(FIXED_KEYS)]);

const CODE_RE = /^[A-Za-z0-9]{2,20}$/;

/** A complete, valid binding map: unknown or clashing entries fall back to the defaults. */
export function normalizeKeys(keys) {
  const out = { ...DEFAULT_KEYS };
  if (!keys || typeof keys !== "object") return out;
  const used = new Set();
  for (const [action] of ACTIONS) {
    const code = keys[action];
    if (typeof code === "string" && CODE_RE.test(code) && !RESERVED.includes(code) && !used.has(code)) out[action] = code;
    used.add(out[action]);
  }
  // A default may now clash with a custom key: then keep the custom one and restore all defaults.
  return new Set(Object.values(out)).size === ACTIONS.length ? out : { ...DEFAULT_KEYS };
}

/** The action a key press means, or null. */
export function actionForCode(keys, code) {
  if (FIXED_KEYS[code]) return FIXED_KEYS[code];
  for (const [action, bound] of Object.entries(keys)) if (bound === code) return action;
  return null;
}

/**
 * Bind code to action. If another action had that code, the two swap
 * keys, so every action keeps exactly one key.
 * @returns {{ keys: object, swappedWith: string|null } | { error: string }}
 */
export function rebind(keys, action, code) {
  if (!DEFAULT_KEYS[action]) return { error: "Unknown action." };
  if (!CODE_RE.test(code) || RESERVED.includes(code)) return { error: `${keyLabel(code)} is reserved.` };
  const next = { ...keys };
  const other = Object.keys(next).find((a) => a !== action && next[a] === code) ?? null;
  if (other) next[other] = next[action];
  next[action] = code;
  return { keys: next, swappedWith: other };
}

const NAMED = {
  Space: "Space",
  ShiftLeft: "Left Shift",
  ShiftRight: "Right Shift",
  ControlLeft: "Left Ctrl",
  ControlRight: "Right Ctrl",
  AltLeft: "Left Alt",
  AltRight: "Right Alt",
  Enter: "Enter",
  Backspace: "Backspace",
  CapsLock: "Caps Lock",
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→",
  Escape: "Esc",
  Tab: "Tab",
};

/** A short readable name: KeyW → W, Digit1 → 1, Numpad4 → Num 4. */
export function keyLabel(code) {
  if (NAMED[code]) return NAMED[code];
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  if (code.startsWith("Numpad")) return `Num ${code.slice(6)}`;
  return code;
}
