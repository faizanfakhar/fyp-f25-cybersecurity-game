// ============================================================
// sceneModels.js — which models each scene needs, so they are
// loaded before the scene starts (BootScene for the street,
// WorldScene.goTo() during the door fade for interiors). Pure.
// ============================================================

import { MODEL } from "./manifest";

const PEOPLE = [MODEL.player, ...MODEL.npcs];
const STREET = [
  MODEL.tree, MODEL.lamp, MODEL.bench, MODEL.bin, MODEL.parasol, MODEL.cafeTable, ...MODEL.cars,
];
const FURNITURE = [
  MODEL.desk, MODEL.chair, MODEL.monitor, MODEL.laptop, MODEL.sofa, MODEL.bed, MODEL.shelf, MODEL.plant,
];

/** @returns {string[]} model keys to preload before starting sceneKey */
export function modelsForScene(sceneKey) {
  if (sceneKey === "CityScene") return [...PEOPLE, ...STREET];
  // Nexus Corp's tailgater (#19) is a townsperson model.
  if (sceneKey === "OfficeScene") return [MODEL.player, MODEL.staff, MODEL.npcs[2], ...FURNITURE];
  return [MODEL.player, MODEL.staff, ...FURNITURE];
}
