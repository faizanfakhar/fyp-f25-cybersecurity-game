// ============================================================
// minigames/registry.js — Mini-game launcher (GAME_PLAN §7, M).
// Each mini-game is a 2D Phaser scene registered here by gameId
// (Phase 4 adds router-setup and password-forge). The launcher
// adds the scene on first use and runs it on top of the 3D world;
// the scene emits EVENTS.MINIGAME_RESULT with
//   { gameId, score, durationMs, events: [{ t, type }] }
// and stops itself. ScenarioRunner sends that to the server.
// ============================================================

import RouterSetupGame from "./RouterSetupGame";
import PasswordForgeGame from "./PasswordForgeGame";

/** gameId → { sceneKey, Scene } */
export const MINIGAMES = Object.freeze({
  "router-setup": { sceneKey: "RouterSetupGame", Scene: RouterSetupGame },
  "password-forge": { sceneKey: "PasswordForgeGame", Scene: PasswordForgeGame },
});

export const hasMiniGame = (gameId) => Boolean(MINIGAMES[gameId]);

/** @returns {boolean} launched */
export function launchMiniGame(worldScene, gameId, params = {}) {
  const entry = MINIGAMES[gameId];
  if (!entry) return false;
  const plugin = worldScene.scene;
  if (!plugin.get(entry.sceneKey)) plugin.add(entry.sceneKey, entry.Scene, false);
  if (plugin.isActive(entry.sceneKey)) plugin.stop(entry.sceneKey);
  plugin.launch(entry.sceneKey, { gameId, params });
  plugin.bringToTop(entry.sceneKey);
  return true;
}
