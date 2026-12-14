#!/usr/bin/env node
// ============================================================
// optimize-assets.mjs — turn the raw CC0 packs in assets-src/
// into small GLBs in public/models/ plus public/models/manifest.json.
//
//   npm run assets            optimise everything in assets.config.mjs
//   npm run assets -- --check list what is missing, write nothing
//
// Per model: drop unused animation clips, dedupe, weld, prune,
// reorder + quantize with meshoptimizer and write the GLB with
// EXT_meshopt_compression (three.js decodes it with MeshoptDecoder).
// Textures (Kenney's 12 kB colour maps) are embedded as they are;
// set WEBP=1 with `sharp` installed to convert them to WebP.
// The manifest records the scale and offset that fit each model to
// the placeholder it replaces (src/game/assets/fit.js).
// ============================================================

import { existsSync, mkdirSync, writeFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Logger, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTMeshoptCompression } from "@gltf-transform/extensions";
import { dedup, getBounds, prune, quantize, reorder, weld } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";
import CONFIG, { PACK_CREDITS } from "./assets.config.mjs";
import { computeFit } from "../src/game/assets/fit.js";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "assets-src");
const OUT = join(ROOT, "public", "models");
const checkOnly = process.argv.includes("--check");

const missing = CONFIG.filter((m) => !existsSync(join(SRC, m.pack, m.file)));
if (missing.length) {
  console.error(`Missing ${missing.length} source model(s). Download the packs listed in docs/ASSETS.md into assets-src/:`);
  for (const m of missing) console.error(`  ${m.key}: assets-src/${m.pack}/${m.file}`);
  if (checkOnly || missing.length === CONFIG.length) process.exit(1);
}
if (checkOnly) {
  console.log(`All ${CONFIG.length} source models present.`);
  process.exit(0);
}

await MeshoptEncoder.ready;
const io = new NodeIO()
  .setLogger(new Logger(Logger.Verbosity.WARN))
  .registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
const sharp = process.env.WEBP ? (await import("sharp").catch(() => null))?.default : null;
if (process.env.WEBP && !sharp) console.warn("WEBP=1 but sharp is not installed: keeping PNG textures.");

mkdirSync(OUT, { recursive: true });
const manifest = { generatedBy: "scripts/optimize-assets.mjs", models: {} };
let inBytes = 0;
let outBytes = 0;

for (const entry of CONFIG) {
  const src = join(SRC, entry.pack, entry.file);
  if (!existsSync(src)) continue;
  const doc = await io.read(src);
  const root = doc.getRoot();

  if (entry.animations) {
    const keep = new Set(entry.animations);
    for (const anim of root.listAnimations()) if (!keep.has(anim.getName())) anim.dispose();
  } else {
    for (const anim of root.listAnimations()) anim.dispose();
  }

  // Bounds before compression: quantize moves vertices into a scaled space.
  const scene = root.getDefaultScene() ?? root.listScenes()[0];
  const fit = computeFit(getBounds(scene), entry.fit, { lift: entry.lift, center: entry.center });

  const transforms = [dedup(), weld(), prune(), reorder({ encoder: MeshoptEncoder }), quantize()];
  if (sharp) {
    const { textureCompress } = await import("@gltf-transform/functions");
    transforms.push(textureCompress({ encoder: sharp, targetFormat: "webp" }));
  }
  await doc.transform(...transforms);
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({
    method: EXTMeshoptCompression.EncoderMethod.QUANTIZE,
  });

  let triangles = 0;
  for (const mesh of root.listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      triangles += (prim.getIndices()?.getCount() ?? prim.getAttribute("POSITION").getCount()) / 3;
    }
  }

  const file = `${entry.key}.glb`;
  writeFileSync(join(OUT, file), await io.writeBinary(doc));
  const before = statSync(src).size;
  const after = statSync(join(OUT, file)).size;
  inBytes += before;
  outBytes += after;

  manifest.models[entry.key] = {
    url: `models/${file}`,
    ...fit,
    rotY: entry.rotY ?? 0,
    triangles,
    skinned: root.listSkins().length > 0,
    animations: root.listAnimations().map((a) => a.getName()),
    bytes: after,
    source: `${PACK_CREDITS[entry.pack]?.title ?? entry.pack} — ${entry.file.split("/").pop()}`,
  };
  console.log(
    `${entry.key.padEnd(18)} ${String(triangles).padStart(5)} tris  ${kb(before).padStart(8)} → ${kb(after).padStart(8)}`,
  );
}

writeFileSync(join(OUT, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log(`\n${Object.keys(manifest.models).length} models: ${kb(inBytes)} → ${kb(outBytes)}. Wrote public/models/manifest.json`);

function kb(bytes) {
  return `${(bytes / 1024).toFixed(1)} kB`;
}
