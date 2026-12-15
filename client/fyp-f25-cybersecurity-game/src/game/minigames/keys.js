// ============================================================
// keys.js — key names the mini-games bind → KeyboardEvent.code.
// Phaser's keyboard plugin is off in this game (InputController
// reads the DOM), so MiniGameScene.key() listens on the window.
// ============================================================

const NAMED = { UP: ["ArrowUp"], DOWN: ["ArrowDown"], LEFT: ["ArrowLeft"], RIGHT: ["ArrowRight"], SPACE: ["Space"], ENTER: ["Enter", "NumpadEnter"] };

/** "LEFT" → ["ArrowLeft"], "A" → ["KeyA"], "1" → ["Digit1", "Numpad1"]. */
export const keyCodes = (name) => NAMED[name] ?? (/^\d$/.test(name) ? [`Digit${name}`, `Numpad${name}`] : [`Key${name.toUpperCase()}`]);

/** Codes that may auto-repeat while held (moving a cursor); the rest fire once per press. */
export const REPEATABLE = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);
