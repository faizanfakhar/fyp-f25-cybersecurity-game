// ============================================================
// manifest.js — reading public/models/manifest.json. Pure, so the
// fallback rules are unit tested: a missing manifest, a missing
// entry or a malformed entry all mean "use the placeholder".
// ============================================================

/** Keys the game asks for. One place, so scenes and the asset script agree. */
export const MODEL = {
  player: "char-player",
  staff: "char-staff",
  npcs: ["char-npc-1", "char-npc-2", "char-npc-3", "char-npc-4", "char-npc-5", "char-npc-6"],
  tree: "street-tree",
  lamp: "street-lamp",
  bench: "street-bench",
  bin: "street-bin",
  parasol: "street-parasol",
  cafeTable: "street-cafe-table",
  cars: ["car-sedan", "car-suv", "car-taxi", "car-hatchback", "car-van"],
  desk: "furn-desk",
  chair: "furn-chair",
  monitor: "furn-monitor",
  laptop: "furn-laptop",
  sofa: "furn-sofa",
  bed: "furn-bed",
  shelf: "furn-shelf",
  plant: "furn-plant",
};

const EMPTY = Object.freeze({ models: {} });

const isVec3 = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);

/** Keep only well-formed entries; anything else falls back to placeholders. */
export function normalizeManifest(json) {
  if (!json || typeof json !== "object" || typeof json.models !== "object" || !json.models) return EMPTY;
  const models = {};
  for (const [key, e] of Object.entries(json.models)) {
    if (!e || typeof e.url !== "string" || !(e.scale > 0) || !isVec3(e.offset)) continue;
    models[key] = {
      url: e.url,
      scale: e.scale,
      offset: e.offset,
      rotY: Number.isFinite(e.rotY) ? e.rotY : 0,
      animations: Array.isArray(e.animations) ? e.animations : [],
      skinned: Boolean(e.skinned),
      clipSpeed: e.clipSpeed && e.clipSpeed.walk > 0 && e.clipSpeed.run > 0 ? { walk: e.clipSpeed.walk, run: e.clipSpeed.run } : null,
      paint: typeof e.paint === "string" ? e.paint : null,
    };
  }
  return { models };
}

/** @returns {object|null} the entry, or null when the placeholder should be used */
export function modelEntry(manifest, key) {
  return manifest?.models?.[key] ?? null;
}

/** Variant i of a list of keys, skipping ones the manifest lacks. */
export function pickVariant(manifest, keys, i) {
  const present = keys.filter((k) => modelEntry(manifest, k));
  return present.length ? present[i % present.length] : null;
}

/** Group places by the model variant each one gets. */
export function splitByVariant(manifest, keys, places) {
  const groups = new Map();
  places.forEach((place, i) => {
    const key = pickVariant(manifest, keys, i);
    if (!key) return;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(place);
  });
  return groups;
}

/** Resolve a manifest url against the app base (Vite BASE_URL). */
export function resolveUrl(base, url) {
  if (/^(https?:)?\/\//.test(url) || url.startsWith("/")) return url;
  return `${base.endsWith("/") ? base : `${base}/`}${url}`;
}
