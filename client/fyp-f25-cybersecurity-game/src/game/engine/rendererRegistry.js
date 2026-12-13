// ============================================================
// rendererRegistry.js — every three.js WebGLRenderer Enable3D
// creates for a game. Enable3D never disposes them itself (its
// shutdown handler leaves dispose() commented out), so the game
// teardown in createGame.js does it from this list.
// ============================================================

const registry = new WeakMap();

export function registerRenderer(game, renderer) {
  if (!registry.has(game)) registry.set(game, new Set());
  registry.get(game).add(renderer);
}

export function takeRenderers(game) {
  const set = registry.get(game) ?? new Set();
  registry.delete(game);
  return [...set];
}

/** A scene that disposed its own renderer on shutdown drops it here. */
export function unregisterRenderer(game, renderer) {
  registry.get(game)?.delete(renderer);
}
