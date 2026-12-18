// ============================================================
// textures.config.mjs — the CC0 surface textures the world uses.
// Read by scripts/fetch-textures.mjs, which downloads them from
// Poly Haven (polyhaven.com, all CC0), resizes and writes
// public/textures/<key>_{color,normal,rough}.jpg plus manifest.json.
//
//   key    id the game asks for (TEXTURE in src/game/render/textures.js)
//   id     Poly Haven asset id
//   size   output pixels (square)
//   maps   which maps to keep: color always; normal, rough optional
// ============================================================

export default [
  // Street
  { key: "asphalt", id: "clean_asphalt", size: 1024, maps: ["color", "normal", "rough"] },
  { key: "paving", id: "square_concrete_pavers", size: 1024, maps: ["color", "normal", "rough"] },
  { key: "grass", id: "leafy_grass", size: 512, maps: ["color", "normal"] },
  { key: "concrete", id: "concrete_wall_008", size: 512, maps: ["color", "normal"] },
  // Façades
  { key: "plaster", id: "white_plaster_02", size: 512, maps: ["color", "normal"] },
  { key: "brick", id: "red_brick_03", size: 512, maps: ["color", "normal"] },
  { key: "sandstone", id: "white_sandstone_blocks_02", size: 512, maps: ["color", "normal"] },
  { key: "facade-tiles", id: "rectangular_facade_tiles", size: 512, maps: ["color", "normal"] },
  { key: "corrugated", id: "corrugated_iron_02", size: 512, maps: ["color", "normal", "rough"] },
  { key: "roof", id: "concrete_floor_02", size: 512, maps: ["color"] },
  // Interiors
  { key: "wood-floor", id: "wood_floor", size: 512, maps: ["color", "normal", "rough"] },
  { key: "floor-tiles", id: "large_grey_tiles", size: 512, maps: ["color", "normal", "rough"] },
  { key: "stone-tiles", id: "large_floor_tiles_02", size: 512, maps: ["color", "normal", "rough"] },
  { key: "laminate", id: "laminate_floor_02", size: 512, maps: ["color", "normal", "rough"] },
  { key: "white-tiles", id: "long_white_tiles", size: 512, maps: ["color", "normal", "rough"] },
  { key: "wall-plaster", id: "painted_plaster_wall", size: 512, maps: ["color", "normal"] },
];
