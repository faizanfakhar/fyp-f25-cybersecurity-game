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
//   clips   { sourceName: gameName } rename map, applied before `animations`
//   recolor { materialName: "#rrggbb" } new base colours (skin, hair)
//   clipSpeed  { walk, run } m/s the walk / run clips cover at the
//           fitted height (measured from the foot bones), so feet do
//           not slide when the animator matches playback to speed
//   paint   material name tinted per instance (car body paint)
//   bake    bake material colours into vertices and join: one draw
//           call per model (scripts/bakeColors.mjs; untextured only)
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
  quaternius: "quaternius",
};

const CHARACTER_CLIPS = ["idle", "walk", "sprint", "interact-right"];
export const character = (key, name) => ({
  key,
  pack: PACK.characters,
  file: GLB(name),
  fit: { y: 1.7 },
  animations: CHARACTER_CLIPS,
});

// Quaternius rigs: two clip naming schemes.
const RIG_CLIPS = {
  character: {
    "CharacterArmature|Idle": "idle",
    "CharacterArmature|Walk": "walk",
    "CharacterArmature|Run": "sprint",
    "CharacterArmature|Interact": "interact-right",
  },
  man: { "HumanArmature|Man_Idle": "idle", "HumanArmature|Man_Walk": "walk", "HumanArmature|Man_Run": "sprint" },
  woman: { "HumanArmature|Female_Idle": "idle", "HumanArmature|Female_Walk": "walk", "HumanArmature|Female_Run": "sprint" },
};
// Everyday South Asian skin tones and dark hair (the packs default to pale skin, blond hair).
const SKIN = ["#a4704c", "#8d5a3b", "#b98563", "#7a4b31", "#9c6a48", "#c09070"];
const HAIR = "#1a1311";
const person = (key, file, rig, speed, skin, extra = {}) => ({
  key,
  pack: PACK.quaternius,
  file: `${file}.glb`,
  fit: { y: 1.72 },
  clips: RIG_CLIPS[rig],
  animations: CHARACTER_CLIPS,
  clipSpeed: speed,
  bake: true,
  recolor: { Skin: SKIN[skin], Skin_Darker: "#6e432b", Hair: HAIR, HairBase: HAIR, Hair_Blond: HAIR, Hair_Brown: HAIR, Eyebrows: HAIR, Moustache: HAIR, ...extra },
});
const SPEED = { character: { walk: 1.02, run: 2.97 }, womanA: { walk: 0.83, run: 2.42 }, man: { walk: 1.22, run: 2.8 }, woman: { walk: 1.27, run: 2.9 } };

export const PACK_CREDITS = {
  [PACK.commercial]: { title: "City Kit (Commercial)", url: "https://kenney.nl/assets/city-kit-commercial" },
  [PACK.suburban]: { title: "City Kit (Suburban)", url: "https://kenney.nl/assets/city-kit-suburban" },
  [PACK.roads]: { title: "City Kit (Roads)", url: "https://kenney.nl/assets/city-kit-roads" },
  [PACK.cars]: { title: "Car Kit", url: "https://kenney.nl/assets/car-kit" },
  [PACK.furniture]: { title: "Furniture Kit", url: "https://kenney.nl/assets/furniture-kit" },
  [PACK.characters]: { title: "Mini Characters", url: "https://kenney.nl/assets/mini-characters" },
  [PACK.quaternius]: { title: "Quaternius (Poly Pizza)", url: "https://poly.pizza/u/Quaternius" },
};

export default [
  // ── Characters ────────────────────────────────────────────
  // Quaternius (CC0) people: realistic proportions. The Kenney
  // mini-characters (character() above) remain a drop-in fallback.
  person("char-player", "casual-character", "character", SPEED.character, 0, { LightBlue: "#3d5a80", Red_Dark: "#5b3a29" }),
  person("char-npc-1", "animated-woman-a", "character", SPEED.womanA, 2, { Orange: "#9b2c3a", White: "#e9e1d4" }),
  person("char-npc-2", "man", "man", SPEED.man, 1, { Shirt: "#d9d4c7", Pants: "#3c3f44" }),
  person("char-npc-3", "woman", "woman", SPEED.woman, 4, { Jacket: "#2f4f4f", LightJacket: "#6b8e8e" }),
  person("char-npc-4", "man-in-suit", "man", SPEED.man, 3),
  person("char-npc-5", "woman-casual", "woman", SPEED.woman, 5, { Shirt: "#7b3f61" }),
  person("char-npc-6", "animated-woman-b", "character", SPEED.womanA, 1, { LimeGreen: "#2e6b4f", Red: "#7c2d12" }),
  person("char-staff", "business-man", "character", SPEED.character, 1),

  // ── Street ────────────────────────────────────────────────
  { key: "street-bench", pack: PACK.furniture, file: FURN("bench"), fit: { y: 1.0 }, recolor: { wood: "#7a5a3c" } },
  { key: "street-bin", pack: PACK.furniture, file: FURN("trashcan"), fit: { y: 0.95 }, recolor: { metal: "#2f4a3a", metalDark: "#1e2b24" } },
  { key: "street-parasol", pack: PACK.commercial, file: GLB("detail-parasol-a"), fit: { y: 2.6 } },
  { key: "street-cafe-table", pack: PACK.furniture, file: FURN("tableRound"), fit: { y: 0.78 }, recolor: { wood: "#6b4a33" } },
  // Quaternius cars (CC0); body paint tinted per parked car.
  { key: "car-sedan", pack: PACK.quaternius, file: "car.glb", fit: { z: 4.3 }, paint: "LightBlue", bake: true },
  { key: "car-suv", pack: PACK.quaternius, file: "suv.glb", fit: { z: 4.6 }, paint: "White", bake: true },
  { key: "car-taxi", pack: PACK.quaternius, file: "sports-car.glb", fit: { z: 4.4 }, paint: "White", bake: true },
  { key: "car-hatchback", pack: PACK.quaternius, file: "car.glb", fit: { z: 3.9 }, paint: "LightBlue", bake: true },
  { key: "car-van", pack: PACK.quaternius, file: "pickup.glb", fit: { z: 5.0 } },

  // ── Indoors ───────────────────────────────────────────────
  { key: "furn-desk", pack: PACK.furniture, file: FURN("desk"), fit: { x: 1.6 }, recolor: { wood: "#6b4a33", metal: "#3a3d42" } },
  { key: "furn-chair", pack: PACK.furniture, file: FURN("chairDesk"), fit: { y: 1.05 }, recolor: { carpet: "#2b2f36", metalMedium: "#55595f" } },
  { key: "furn-monitor", pack: PACK.furniture, file: FURN("computerScreen"), fit: { x: 0.62 }, lift: 0.78, recolor: { metal: "#1c1f24", metalDark: "#0e1013" } },
  { key: "furn-laptop", pack: PACK.furniture, file: FURN("laptop"), fit: { x: 0.38 }, lift: 0.78, recolor: { metal: "#9ca3ab", metalMedium: "#6b7179", metalDark: "#1c1f24" } },
  { key: "furn-sofa", pack: PACK.furniture, file: FURN("loungeSofa"), fit: { x: 2.0 }, recolor: { carpet: "#5d6b66", wood: "#4a3324" } },
  { key: "furn-bed", pack: PACK.furniture, file: FURN("bedDouble"), fit: { z: 2.1 }, recolor: { carpet: "#7a5c4a", carpetWhite: "#ece6dc", wood: "#5a3e2b", metal: "#3a3d42" } },
  { key: "furn-shelf", pack: PACK.furniture, file: FURN("bookcaseOpen"), fit: { y: 1.8 }, recolor: { wood: "#6b4a33" } },
  { key: "furn-plant", pack: PACK.furniture, file: FURN("pottedPlant"), fit: { y: 0.95 }, recolor: { plant: "#3f6b35", wood: "#8a6a50", woodDark: "#4a3324" } },
];
