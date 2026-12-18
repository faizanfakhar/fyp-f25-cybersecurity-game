#!/usr/bin/env node
// ============================================================
// fetch-textures.mjs — download the CC0 textures listed in
// textures.config.mjs from Poly Haven, resize them with sharp and
// write public/textures/*.jpg + manifest.json (real-world tile
// size in metres, author, source). Run: npm run textures
// ============================================================

import { mkdirSync, writeFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import CONFIG from "./textures.config.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "public", "textures");
const API = "https://api.polyhaven.com";
const MAP = { color: "Diffuse", normal: "nor_gl", rough: "Rough" };
const UA = { "User-Agent": "cybercity-asset-script" };

const json = async (url) => (await fetch(url, { headers: UA })).json();
const bytes = async (url) => Buffer.from(await (await fetch(url, { headers: UA })).arrayBuffer());

mkdirSync(OUT, { recursive: true });
const manifest = { generatedBy: "scripts/fetch-textures.mjs", licence: "CC0 (polyhaven.com)", textures: {} };
let total = 0;

for (const t of CONFIG) {
  const [info, files] = await Promise.all([json(`${API}/info/${t.id}`), json(`${API}/files/${t.id}`)]);
  const entry = {
    size: Math.round(info.dimensions?.[0] ?? 2000) / 1000, // metres one tile covers
    name: info.name,
    authors: Object.keys(info.authors ?? {}),
    source: `https://polyhaven.com/a/${t.id}`,
    maps: {},
  };
  for (const map of t.maps) {
    const url = files[MAP[map]]?.["2k"]?.jpg?.url ?? files[MAP[map]]?.["1k"]?.jpg?.url;
    if (!url) throw new Error(`${t.id}: no ${map} map`);
    const file = `${t.key}_${map}.jpg`;
    const quality = map === "color" ? 82 : 78;
    await sharp(await bytes(url)).resize(t.size, t.size).jpeg({ quality, mozjpeg: true }).toFile(join(OUT, file));
    entry.maps[map] = `textures/${file}`;
    total += statSync(join(OUT, file)).size;
  }
  manifest.textures[t.key] = entry;
  console.log(`${t.key.padEnd(14)} ${t.id} (${entry.size} m) ${t.maps.join("+")}`);
}

writeFileSync(join(OUT, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`\n${CONFIG.length} textures, ${(total / 1024 / 1024).toFixed(2)} MB in public/textures/`);
