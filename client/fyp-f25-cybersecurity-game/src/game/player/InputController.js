// ============================================================
// InputController.js — keyboard + pointer-lock mouse input, and
// on touch devices the on-screen controls (touchInput.js).
// Plain DOM listeners (not Phaser's input plugin) so the whole
// thing is removed with one destroy() and never leaks between
// game mounts.
//
// Touch devices have no pointer lock: "lock" simply means play,
// so every place that re-locks after the phone, an encounter or
// the pause menu works the same on a phone.
// ============================================================

import EventBus from "../engine/EventBus";
import { EVENTS } from "../engine/events";
import { isInputActive, setPointerLocked, getSessionStatus } from "../store/bridge";
import { SESSION_STATUS } from "../store/sessionStore";
import { isTouchUi } from "../engine/device";
import { readStick, consumeTouchLook, consumeTouchJump, resetTouchInput } from "./touchInput";
import { actionForCode, DEFAULT_KEYS } from "./keyBindings";
import { useSettingsStore } from "../store/settingsStore";

// Movement keys come from the player's bindings (settings → Controls);
// arrows and right Shift always work too (keyBindings.js).
const MOVE_ACTIONS = ["forward", "back", "left", "right", "run", "jump"];
const currentKeys = () => useSettingsStore.getState().keys ?? DEFAULT_KEYS;

function isTypingTarget(el) {
  if (!el) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
}

export default class InputController {
  /** @param {HTMLElement} lockTarget element that receives pointer lock */
  constructor(lockTarget, { touch = isTouchUi() } = {}) {
    this.lockTarget = lockTarget;
    this.touch = touch;
    this.keys = { forward: false, back: false, left: false, right: false, run: false, jump: false };
    this.jumpQueued = false;
    this.interactQueued = false;
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.unsubscribers = [];

    this.onKeyDown = this.onKeyDown.bind(this);
    this.onKeyUp = this.onKeyUp.bind(this);
    this.onMouseMove = this.onMouseMove.bind(this);
    this.onLockChange = this.onLockChange.bind(this);
    this.onBlur = this.onBlur.bind(this);

    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
    document.addEventListener("mousemove", this.onMouseMove);
    document.addEventListener("pointerlockchange", this.onLockChange);

    this.unsubscribers.push(EventBus.on(EVENTS.RESUME_REQUEST, () => this.requestLock()));
  }

  get locked() {
    return document.pointerLockElement === this.lockTarget;
  }

  /** The touch stick: { x, y, magnitude, run } (zero on desktop). */
  get stick() {
    return this.touch && isInputActive() ? readStick() : null;
  }

  requestLock() {
    if (this.touch) {
      // Nothing to lock on a touch screen: go straight to playing.
      setPointerLocked(true);
      EventBus.emit(EVENTS.POINTER_LOCK_CHANGE, true);
      return;
    }
    if (this.locked || !this.lockTarget.requestPointerLock) return;
    try {
      // Chrome returns a promise and rejects if the user exited the
      // lock less than ~1 s ago; the player can simply click again.
      const result = this.lockTarget.requestPointerLock();
      result?.catch?.(() => {});
    } catch {
      /* unsupported: overlay keeps showing "click to play" */
    }
  }

  onLockChange() {
    const locked = this.locked;
    setPointerLocked(locked);
    EventBus.emit(EVENTS.POINTER_LOCK_CHANGE, locked);
    if (!locked) {
      this.releaseAll();
      // The phone and encounters release the pointer on purpose: not a pause.
      const status = getSessionStatus();
      if (![SESSION_STATUS.PHONE, SESSION_STATUS.ENCOUNTER, SESSION_STATUS.CUTSCENE].includes(status)) EventBus.emit(EVENTS.PAUSE);
    }
  }

  onKeyDown(e) {
    if (isTypingTarget(e.target)) return;
    if (e.code === "Escape") {
      // With pointer lock the browser eats Esc and fires
      // pointerlockchange instead; this branch covers the rest.
      if (isInputActive()) EventBus.emit(EVENTS.PAUSE);
      return;
    }
    const bound = actionForCode(currentKeys(), e.code);
    if (bound === "phone" && !e.repeat) {
      const status = getSessionStatus();
      if (status === SESSION_STATUS.PLAYING || status === SESSION_STATUS.PHONE) {
        e.preventDefault();
        EventBus.emit(EVENTS.PHONE_TOGGLE);
      }
      return;
    }
    if (bound === "interact") {
      if (!e.repeat && isInputActive()) this.interactQueued = true;
      return;
    }
    const action = MOVE_ACTIONS.includes(bound) ? bound : null;
    if (!action || !isInputActive()) return;
    e.preventDefault(); // stop Space/arrows from scrolling the page
    if (action === "jump" && !this.keys.jump) this.jumpQueued = true;
    this.keys[action] = true;
  }

  onKeyUp(e) {
    const action = actionForCode(currentKeys(), e.code);
    if (MOVE_ACTIONS.includes(action)) this.keys[action] = false;
  }

  onMouseMove(e) {
    if (!this.locked || !isInputActive()) return;
    this.mouseDX += e.movementX || 0;
    this.mouseDY += e.movementY || 0;
  }

  onBlur() {
    this.releaseAll();
  }

  releaseAll() {
    if (this.touch) resetTouchInput();
    for (const k of Object.keys(this.keys)) this.keys[k] = false;
    this.jumpQueued = false;
    this.interactQueued = false;
    this.mouseDX = 0;
    this.mouseDY = 0;
  }

  /** Mouse movement since the last call. */
  consumeLook() {
    const d = { dx: this.mouseDX, dy: this.mouseDY };
    if (this.touch) {
      const t = consumeTouchLook();
      if (isInputActive()) {
        d.dx += t.dx;
        d.dy += t.dy;
      }
    }
    this.mouseDX = 0;
    this.mouseDY = 0;
    return d;
  }

  consumeInteract() {
    const i = this.interactQueued;
    this.interactQueued = false;
    return i;
  }

  /** The touch action button (and the tap prompt) call this. */
  queueInteract() {
    if (isInputActive()) this.interactQueued = true;
  }

  /** Release the pointer without pausing (used by the phone). */
  releaseLock() {
    if (this.touch) {
      resetTouchInput();
      setPointerLocked(false);
      return;
    }
    if (this.locked) document.exitPointerLock?.();
  }

  consumeJump() {
    const touchJump = this.touch && consumeTouchJump() && isInputActive();
    if (touchJump) this.jumpQueued = true;
    const j = this.jumpQueued;
    this.jumpQueued = false;
    return j;
  }

  /**
   * @param {{ keepLock?: boolean }} [opts] keepLock: a door transition
   *   hands the locked pointer to the next scene's controller.
   */
  destroy({ keepLock = false } = {}) {
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
    document.removeEventListener("mousemove", this.onMouseMove);
    document.removeEventListener("pointerlockchange", this.onLockChange);
    this.unsubscribers.forEach((u) => u());
    if (this.locked && !keepLock) document.exitPointerLock?.();
  }
}
