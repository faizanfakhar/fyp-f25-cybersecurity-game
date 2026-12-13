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
import BootScene from "../scenes/BootScene";
import CityScene from "../scenes/CityScene";

function loseContext(gl) {
  gl?.getExtension?.("WEBGL_lose_context")?.loseContext();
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
  const { canvas, context } = Canvas({ parent: GAME_CONTAINER_ID, antialias: false });
  canvas.style.display = "block";

  const game = new Phaser.Game(createGameConfig({ canvas, context, scenes: [BootScene, CityScene] }));

  let destroyed = false;
  return function destroyGame() {
    if (destroyed) return;
    destroyed = true;

    const cleanupThree = () => {
      for (const r of takeRenderers(game)) {
        r.dispose();
        r.forceContextLoss();
        r.domElement.remove();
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
