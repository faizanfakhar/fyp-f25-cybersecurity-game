// ============================================================
// EventBus.js — the single channel between React and Phaser.
// A tiny synchronous emitter with no Phaser import, so React
// pages can use it without pulling the engine into their chunk.
// Synchronous on purpose: a RESUME_REQUEST emitted from a click
// handler must reach requestPointerLock() inside the same user
// gesture, or the browser refuses it.
// ============================================================

export function createEventBus() {
  const handlers = new Map();

  function on(event, fn) {
    if (!handlers.has(event)) handlers.set(event, new Set());
    handlers.get(event).add(fn);
    return () => off(event, fn);
  }

  function off(event, fn) {
    handlers.get(event)?.delete(fn);
  }

  function once(event, fn) {
    const unsubscribe = on(event, (...args) => {
      unsubscribe();
      fn(...args);
    });
    return unsubscribe;
  }

  function emit(event, ...args) {
    const set = handlers.get(event);
    if (!set) return;
    // Copy so a handler can (un)subscribe while we iterate: handlers added
    // during an emit must not run in that same emit.
    // oxlint-disable-next-line unicorn/no-useless-spread
    for (const fn of [...set]) fn(...args);
  }

  function clear() {
    handlers.clear();
  }

  function listenerCount(event) {
    return handlers.get(event)?.size ?? 0;
  }

  return { on, off, once, emit, clear, listenerCount };
}

export const EventBus = createEventBus();
export default EventBus;
