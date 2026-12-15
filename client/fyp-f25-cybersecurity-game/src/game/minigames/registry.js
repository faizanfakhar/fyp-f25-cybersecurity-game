// ============================================================
// minigames/registry.js — Mini-game launcher (GAME_PLAN §7, M).
// Each mini-game is a 2D Phaser scene registered here by gameId
// (Phase 4: router-setup, password-forge; Phase 5: red-flag-hunt,
// ransomware-recovery; Phase 6: log-detective, packet-firewall,
// network-isolator, patch-rush; Phase 7: segment-the-plant). The launcher
// adds the scene on first use and runs it on top of the 3D world;
// the scene emits EVENTS.MINIGAME_RESULT with
//   { gameId, score, durationMs, events: [{ t, type }] }
// and stops itself. ScenarioRunner sends that to the server.
// ============================================================

import RouterSetupGame from "./RouterSetupGame";
import PasswordForgeGame from "./PasswordForgeGame";
import RedFlagHuntGame from "./RedFlagHuntGame";
import RansomwareRecoveryGame from "./RansomwareRecoveryGame";
import LogDetectiveGame from "./LogDetectiveGame";
import PacketFirewallGame from "./PacketFirewallGame";
import NetworkIsolatorGame from "./NetworkIsolatorGame";
import PatchRushGame from "./PatchRushGame";
import SegmentThePlantGame from "./SegmentThePlantGame";

/** gameId → { sceneKey, Scene } */
export const MINIGAMES = Object.freeze({
  "router-setup": { sceneKey: "RouterSetupGame", Scene: RouterSetupGame },
  "password-forge": { sceneKey: "PasswordForgeGame", Scene: PasswordForgeGame },
  "red-flag-hunt": { sceneKey: "RedFlagHuntGame", Scene: RedFlagHuntGame },
  "ransomware-recovery": { sceneKey: "RansomwareRecoveryGame", Scene: RansomwareRecoveryGame },
  "log-detective": { sceneKey: "LogDetectiveGame", Scene: LogDetectiveGame },
  "packet-firewall": { sceneKey: "PacketFirewallGame", Scene: PacketFirewallGame },
  "network-isolator": { sceneKey: "NetworkIsolatorGame", Scene: NetworkIsolatorGame },
  "patch-rush": { sceneKey: "PatchRushGame", Scene: PatchRushGame },
  "segment-the-plant": { sceneKey: "SegmentThePlantGame", Scene: SegmentThePlantGame },
});

export const hasMiniGame = (gameId) => Boolean(MINIGAMES[gameId]);

/** Close every open mini-game without a result. */
export function stopMiniGames(worldScene) {
  const plugin = worldScene.scene;
  for (const { sceneKey } of Object.values(MINIGAMES)) if (plugin.get(sceneKey) && plugin.isActive(sceneKey)) plugin.stop(sceneKey);
}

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
