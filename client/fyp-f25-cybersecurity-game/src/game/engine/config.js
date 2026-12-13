// ============================================================
// config.js — Phaser game config for CyberCity.
// WebGL on a custom canvas whose context attributes match what
// three.js needs (Enable3D's Canvas helper), transparent so the
// three.js canvas underneath shows through, RESIZE scaling so it
// always fills the React container.
// ============================================================

import * as Phaser from "phaser";

export { GAME_CONTAINER_ID } from "./constants";
import { GAME_CONTAINER_ID } from "./constants";

export function createGameConfig({ canvas, context, scenes }) {
  return {
    type: Phaser.WEBGL,
    canvas,
    context,
    parent: GAME_CONTAINER_ID,
    transparent: true,
    backgroundColor: "rgba(0,0,0,0)",
    banner: false,
    scale: {
      mode: Phaser.Scale.RESIZE,
      autoCenter: Phaser.Scale.NO_CENTER,
      width: "100%",
      height: "100%",
    },
    // Keep running when React overlays steal focus.
    disableContextMenu: true,
    input: { keyboard: false, mouse: true, touch: true, gamepad: false },
    fps: { target: 60, smoothStep: true },
    scene: scenes,
  };
}
