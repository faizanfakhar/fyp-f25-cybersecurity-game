// ============================================================
// assets.config.mjs — which CC0 models the game uses and how big
// they are in the world. Read by scripts/optimize-assets.mjs.
//
//   key     id the game asks for (MODEL in src/game/assets/manifest.js)
//   pack    folder under assets-src/ (an unzipped kenney.nl pack)
//   file    model file inside that pack
//   fit     scale so one axis of the bounding box has this size (m):
//           { y: 1.7 } height, { z: 4.2 } length, { x: 1.6 } width,
//           { max: 1 } largest side
//   rotY    extra turn (radians) so the model's front faces +Z, the
//           convention every placeholder prefab uses
//   lift    raise the base by this much (props that sit on a desk)
//   center  false keeps the model's own X/Z pivot (default: centred)
//   animations  clips to keep (others are dropped to save bytes)
// ============================================================

const GLB = (name) => `Models/GLB format/${name}.glb`;
const FURN = (name) => `Models/GLTF format/${name}.glb`;
const PACK = {
  commercial: "city-kit-commercial",
  suburban: "city-kit-suburban",
  roads: "city-kit-roads",
  cars: "car-kit",
  furniture: "furniture-kit",
  characters: "mini-characters",
};

const CHARACTER_CLIPS = ["idle", "walk", "sprint", "interact-right"];
const character = (key, name) => ({
  key,
  pack: PACK.characters,
  file: GLB(name),
  fit: { y: 1.7 },
  animations: CHARACTER_CLIPS,
});

export const PACK_CREDITS = {
  [PACK.commercial]: { title: "City Kit (Commercial)", url: "https://kenney.nl/assets/city-kit-commercial" },
  [PACK.suburban]: { title: "City Kit (Suburban)", url: "https://kenney.nl/assets/city-kit-suburban" },
  [PACK.roads]: { title: "City Kit (Roads)", url: "https://kenney.nl/assets/city-kit-roads" },
  [PACK.cars]: { title: "Car Kit", url: "https://kenney.nl/assets/car-kit" },
  [PACK.furniture]: { title: "Furniture Kit", url: "https://kenney.nl/assets/furniture-kit" },
  [PACK.characters]: { title: "Mini Characters", url: "https://kenney.nl/assets/mini-characters" },
};

export default [
  // ── Characters ────────────────────────────────────────────
  character("char-player", "character-male-a"),
  character("char-npc-1", "character-female-a"),
  character("char-npc-2", "character-male-b"),
  character("char-npc-3", "character-female-c"),
  character("char-npc-4", "character-male-d"),
  character("char-npc-5", "character-female-e"),
  character("char-npc-6", "character-male-f"),
  character("char-staff", "character-worker"),

  // ── Street ────────────────────────────────────────────────
  { key: "street-tree", pack: PACK.suburban, file: GLB("tree-large"), fit: { y: 4.2 } },
  { key: "street-lamp", pack: PACK.roads, file: GLB("light-square"), fit: { y: 5.4 }, center: false },
  { key: "street-bench", pack: PACK.furniture, file: FURN("bench"), fit: { y: 1.0 } },
  { key: "street-bin", pack: PACK.furniture, file: FURN("trashcan"), fit: { y: 0.95 } },
  { key: "street-parasol", pack: PACK.commercial, file: GLB("detail-parasol-a"), fit: { y: 2.6 } },
  { key: "street-cafe-table", pack: PACK.furniture, file: FURN("tableRound"), fit: { y: 0.78 } },
  { key: "car-sedan", pack: PACK.cars, file: GLB("sedan"), fit: { z: 4.2 } },
  { key: "car-suv", pack: PACK.cars, file: GLB("suv"), fit: { z: 4.4 } },
  { key: "car-taxi", pack: PACK.cars, file: GLB("taxi"), fit: { z: 4.2 } },
  { key: "car-hatchback", pack: PACK.cars, file: GLB("hatchback-sports"), fit: { z: 3.9 } },
  { key: "car-van", pack: PACK.cars, file: GLB("van"), fit: { z: 4.6 } },

  // ── Indoors ───────────────────────────────────────────────
  { key: "furn-desk", pack: PACK.furniture, file: FURN("desk"), fit: { x: 1.6 } },
  { key: "furn-chair", pack: PACK.furniture, file: FURN("chairDesk"), fit: { y: 1.05 } },
  { key: "furn-monitor", pack: PACK.furniture, file: FURN("computerScreen"), fit: { x: 0.62 }, lift: 0.78 },
  { key: "furn-laptop", pack: PACK.furniture, file: FURN("laptop"), fit: { x: 0.38 }, lift: 0.78 },
  { key: "furn-sofa", pack: PACK.furniture, file: FURN("loungeSofa"), fit: { x: 2.0 } },
  { key: "furn-bed", pack: PACK.furniture, file: FURN("bedDouble"), fit: { z: 2.1 } },
  { key: "furn-shelf", pack: PACK.furniture, file: FURN("bookcaseOpen"), fit: { y: 1.8 } },
  { key: "furn-plant", pack: PACK.furniture, file: FURN("pottedPlant"), fit: { y: 0.95 } },
];
