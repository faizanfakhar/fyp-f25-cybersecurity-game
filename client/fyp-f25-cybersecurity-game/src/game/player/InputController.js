// ============================================================
// InputController.js — keyboard + pointer-lock mouse input.
// Plain DOM listeners (not Phaser's input plugin) so the whole
// thing is removed with one destroy() and never leaks between
// game mounts. Touch controls arrive in Phase 9.
// ============================================================

import EventBus from "../engine/EventBus";
import { EVENTS } from "../engine/events";
import { isInputActive, setPointerLocked } from "../store/bridge";

const KEY_MAP = {
  KeyW: "forward",
  ArrowUp: "forward",
  KeyS: "back",
  ArrowDown: "back",
  KeyA: "left",
  ArrowLeft: "left",
  KeyD: "right",
  ArrowRight: "right",
  ShiftLeft: "run",
  ShiftRight: "run",
  Space: "jump",
};

function isTypingTarget(el) {
  if (!el) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
}

export default class InputController {
  /** @param {HTMLElement} lockTarget element that receives pointer lock */
  constructor(lockTarget) {
    this.lockTarget = lockTarget;
    this.keys = { forward: false, back: false, left: false, right: false, run: false, jump: false };
    this.jumpQueued = false;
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

  requestLock() {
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
      EventBus.emit(EVENTS.PAUSE);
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
    const action = KEY_MAP[e.code];
    if (!action || !isInputActive()) return;
    e.preventDefault(); // stop Space/arrows from scrolling the page
    if (action === "jump" && !this.keys.jump) this.jumpQueued = true;
    this.keys[action] = true;
  }

  onKeyUp(e) {
    const action = KEY_MAP[e.code];
    if (action) this.keys[action] = false;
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
    for (const k of Object.keys(this.keys)) this.keys[k] = false;
    this.jumpQueued = false;
    this.mouseDX = 0;
    this.mouseDY = 0;
  }

  /** Mouse movement since the last call. */
  consumeLook() {
    const d = { dx: this.mouseDX, dy: this.mouseDY };
    this.mouseDX = 0;
    this.mouseDY = 0;
    return d;
  }

  consumeJump() {
    const j = this.jumpQueued;
    this.jumpQueued = false;
    return j;
  }

  destroy() {
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
    document.removeEventListener("mousemove", this.onMouseMove);
    document.removeEventListener("pointerlockchange", this.onLockChange);
    this.unsubscribers.forEach((u) => u());
    if (this.locked) document.exitPointerLock?.();
  }
}
