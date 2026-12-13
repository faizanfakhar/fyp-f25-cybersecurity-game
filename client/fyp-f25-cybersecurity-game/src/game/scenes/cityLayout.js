// ============================================================
// cityLayout.js — data for the Phase 1 street blockout.
// One straight street along the X axis. Buildings stand on both
// sides with their door facing the road. Units are metres.
//
//        z = -  north side   ┌──┐ ┌──┐ ┌──┐
//        z = -7.5 pavement   ────────────────
//        z =  0   road       ═══════════════  → +x
//        z = +7.5 pavement   ────────────────
//        z = +    south side ┌──┐ ┌──┐ ┌──┐ ┌──┐
//
// Phase 2 replaces the boxes with CC0 models but keeps the ids.
// ============================================================

export const STREET = Object.freeze({
  length: 200, // x from -100 to +100
  roadWidth: 10,
  pavementWidth: 5,
  groundSize: 260,
});

export const PAVEMENT_EDGE = STREET.roadWidth / 2 + STREET.pavementWidth; // 10
export const BUILDING_SETBACK = 2; // gap between pavement and front wall

/**
 * Order = unlock order from GAME_PLAN §3. side: -1 north, +1 south.
 * sceneKey: the interior scene its door opens; null for the cafe,
 * because "The Street" location is CityScene itself.
 */
export const LOCATIONS = Object.freeze([
  { id: "home", name: "Home", sceneKey: "HomeScene", x: -70, side: 1, width: 14, depth: 12, height: 9, color: 0xf2c57c },
  { id: "street", name: "Daily Grind Cafe", sceneKey: null, x: -45, side: -1, width: 16, depth: 12, height: 7, color: 0xd98c5f },
  { id: "mail", name: "Mail Centre", sceneKey: "MailCentreScene", x: -15, side: 1, width: 20, depth: 14, height: 10, color: 0x7fb3d5 },
  { id: "bank", name: "SecureBank", sceneKey: "BankScene", x: 15, side: -1, width: 20, depth: 14, height: 14, color: 0x9fd5a8 },
  { id: "office", name: "Nexus Corp", sceneKey: "OfficeScene", x: 45, side: 1, width: 22, depth: 16, height: 30, color: 0x8e9cc9 },
  { id: "hospital", name: "City Hospital", sceneKey: "HospitalScene", x: 72, side: -1, width: 26, depth: 18, height: 18, color: 0xf0f0f0 },
  { id: "plant", name: "Power Plant", sceneKey: "PowerPlantScene", x: 100, side: 1, width: 30, depth: 24, height: 16, color: 0xb0a090 },
]);

/** Centre of a building's footprint. */
export function buildingCenter(loc) {
  const z = loc.side * (PAVEMENT_EDGE + BUILDING_SETBACK + loc.depth / 2);
  return { x: loc.x, y: loc.height / 2, z };
}

/** Point on the front wall where the door is, facing the road. */
export function doorPosition(loc) {
  const z = loc.side * (PAVEMENT_EDGE + BUILDING_SETBACK);
  return { x: loc.x, y: 1.25, z };
}

/** Axis-aligned footprint {minX, maxX, minZ, maxZ}. */
export function footprint(loc) {
  const c = buildingCenter(loc);
  return {
    minX: c.x - loc.width / 2,
    maxX: c.x + loc.width / 2,
    minZ: c.z - loc.depth / 2,
    maxZ: c.z + loc.depth / 2,
  };
}

export function footprintsOverlap(a, b) {
  return a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
}

/** Player spawn: on the pavement in front of Home's door. */
export const SPAWN = Object.freeze({ x: -70, y: 1.2, z: 7.5, yaw: Math.PI });

/** Street-lamp x positions on both pavements. */
export const LAMP_XS = Object.freeze([-90, -60, -30, 0, 30, 60, 90]);

export function locationById(id) {
  return LOCATIONS.find((l) => l.id === id) ?? null;
}

export function locationBySceneKey(sceneKey) {
  return LOCATIONS.find((l) => l.sceneKey === sceneKey) ?? null;
}
