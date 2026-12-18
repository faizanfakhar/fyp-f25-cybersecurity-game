// ============================================================
// bakeColors.mjs — one draw call per model instead of one per
// material. Each untextured material's base colour is written into
// the vertices (COLOR_0), every primitive switches to one shared
// material and the primitives are joined. Materials listed in
// `keep` (a car's body paint, tinted per instance) stay separate.
// Skinned meshes are joined too when their nodes share a skin and a
// transform (gltf-transform's join() skips skinned nodes).
// ============================================================

import { joinPrimitives } from "@gltf-transform/functions";

const key = (node) => `${node.getSkin() ? node.getSkin().getName() || "skin" : "-"}|${node.getMatrix().map((v) => v.toFixed(4)).join(",")}`;

/** @returns {boolean} false when the model was left alone (it has textures) */
export function bakeColors(doc, { keep = [] } = {}) {
  const root = doc.getRoot();
  if (root.listTextures().length) return false;
  const buffer = root.listBuffers()[0];
  const avgRough = [];
  const baked = doc.createMaterial("Baked").setBaseColorFactor([1, 1, 1, 1]).setMetallicFactor(0);

  for (const mesh of root.listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const mat = prim.getMaterial();
      if (mat && keep.includes(mat.getName())) continue;
      const [r, g, b] = mat ? mat.getBaseColorFactor() : [1, 1, 1, 1];
      if (mat) avgRough.push(mat.getRoughnessFactor());
      const count = prim.getAttribute("POSITION").getCount();
      const old = prim.getAttribute("COLOR_0");
      const out = new Float32Array(count * 4);
      for (let i = 0; i < count; i++) {
        const c = old ? old.getElement(i, []) : [1, 1, 1, 1];
        out.set([c[0] * r, c[1] * g, c[2] * b, 1], i * 4);
      }
      prim.setAttribute("COLOR_0", doc.createAccessor().setType("VEC4").setArray(out).setBuffer(buffer));
      for (const sem of prim.listSemantics()) if (sem.startsWith("TEXCOORD")) prim.setAttribute(sem, null);
      prim.setMaterial(baked);
    }
  }
  if (avgRough.length) baked.setRoughnessFactor(avgRough.reduce((a, b) => a + b, 0) / avgRough.length);

  // Join the baked primitives of nodes that share a skin and a transform.
  const groups = new Map();
  for (const node of root.listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const k = key(node);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(node);
  }
  for (const nodes of groups.values()) {
    const target = nodes[0].getMesh();
    const prims = nodes.flatMap((n) => n.getMesh().listPrimitives().filter((p) => p.getMaterial() === baked));
    if (prims.length < 2) continue;
    // Same attribute set everywhere (joinPrimitives requires it).
    const sems = prims.map((p) => p.listSemantics().sort().join());
    if (new Set(sems).size > 1 || new Set(prims.map((p) => Boolean(p.getIndices()))).size > 1) continue;
    const joined = joinPrimitives(prims);
    for (const n of nodes) {
      const m = n.getMesh();
      for (const p of prims) if (m.listPrimitives().includes(p)) m.removePrimitive(p);
    }
    target.addPrimitive(joined);
    for (const n of nodes) if (n.getMesh() !== target && !n.getMesh().listPrimitives().length) n.setMesh(null);
    prims.forEach((p) => p.dispose());
  }
  return true;
}
