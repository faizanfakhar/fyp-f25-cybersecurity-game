// ============================================================
// createGame.js — builds one Phaser + Enable3D game inside the
// React container and returns a teardown function. Imported
// dynamically by PhaserGame.jsx so Phaser, three and Enable3D
// live in their own chunk, loaded only on /play.
//
// Teardown has to clean up what neither library does on its own:
//  - three.js renderers Enable3D created (dispose + lose context)
//  - the <style> tag Enable3D appends on every scene start
//  - the custom WebGL context we created for Phaser
// ============================================================

import * as Phaser from "phaser";
import { Canvas } from "@enable3d/phaser-extension";
import { createGameConfig, GAME_CONTAINER_ID } from "./config";
import { takeRenderers } from "./rendererRegistry";
import EventBus from "./EventBus";
import { EVENTS } from "./events";
import BootScene from "../scenes/BootScene";
import CityScene from "../scenes/CityScene";
import { INTERIOR_SCENES } from "../scenes/interiors";

function loseContext(gl) {
  gl?.getExtension?.("WEBGL_lose_context")?.loseContext();
}

/**
 * Enable3D's Canvas() probes WebGL2 support by opening a context on a
 * throwaway, detached canvas and never releasing it, so each mount of
 * /play would leak one live context (Chrome caps them at ~16). Run fn
 * while recording WebGL contexts made on detached canvases, then lose
 * them. The real game canvas is attached before its context is made.
 */
function withProbeContextsReleased(fn) {
  const proto = HTMLCanvasElement.prototype;
  const original = proto.getContext;
  const probes = [];
  proto.getContext = function getContext(type, ...rest) {
    const ctx = original.call(this, type, ...rest);
    if (ctx && !this.isConnected && /webgl/.test(type)) probes.push(ctx);
    return ctx;
  };
  try {
    return fn();
  } finally {
    proto.getContext = original;
    probes.forEach(loseContext);
  }
}

function removeEnable3dStyles() {
  for (const el of document.head.querySelectorAll("style")) {
    if (el.textContent.includes("#enable3d-three-canvas")) el.remove();
  }
}

export function createGame(container) {
  if (container.id !== GAME_CONTAINER_ID) {
    throw new Error(`Game container must have id="${GAME_CONTAINER_ID}"`);
  }
  const { canvas, context } = withProbeContextsReleased(() =>
    Canvas({ parent: GAME_CONTAINER_ID, antialias: false }),
  );
  canvas.style.display = "block";

  const game = new Phaser.Game(createGameConfig({ canvas, context, scenes: [BootScene, CityScene, ...INTERIOR_SCENES] }));

  // Dev builds only: a handle for profiling from the browser console.
  if (import.meta.env.DEV) window.__cybercityGame = game;

  // In the Expo app: stop rendering while the app is in the background.
  const offBackground = [
    EventBus.on(EVENTS.APP_BACKGROUND, () => game.isRunning && !game.isPaused && game.pause()),
    EventBus.on(EVENTS.APP_FOREGROUND, () => game.isPaused && game.resume()),
  ];

  let destroyed = false;
  return function destroyGame() {
    if (destroyed) return;
    destroyed = true;
    offBackground.forEach((off) => off());
    if (import.meta.env.DEV && window.__cybercityGame === game) delete window.__cybercityGame;

    const cleanupThree = () => {
      // Scenes dispose and unregister their own renderers on shutdown
      // (enable3dCleanup.js); anything still registered is handled here.
      for (const r of takeRenderers(game)) {
        r.dispose();
        r.forceContextLoss();
        r.domElement.remove();
      }
      // Every scene's renderer shares the one three.js canvas: release its
      // context directly, whatever the renderers did.
      const threeCanvas = container.querySelector("#enable3d-three-canvas");
      if (threeCanvas) {
        loseContext(threeCanvas.getContext("webgl2") ?? threeCanvas.getContext("webgl"));
        threeCanvas.remove();
      }
      loseContext(context);
      canvas.remove();
      removeEnable3dStyles();
    };

    // Phaser destroys on its next step. If the loop is not running
    // yet (still booting) there is no next step, so clean up now.
    if (game.isBooted && game.isRunning) {
      game.events.once(Phaser.Core.Events.DESTROY, () => queueMicrotask(cleanupThree));
      game.destroy(true, false);
    } else {
      game.destroy(true, false);
      cleanupThree();
    }
  };
}
