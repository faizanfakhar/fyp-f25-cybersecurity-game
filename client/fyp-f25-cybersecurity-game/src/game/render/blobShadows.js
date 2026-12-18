// ============================================================
// blobShadows.js — soft round contact shadows under people and
// cars when shadow maps are off (low / phone). One instanced quad,
// so any number of them is a single draw call.
// ============================================================

import * as THREE from "three";

let sharedTexture = null;
function blobTexture() {
  if (sharedTexture) return sharedTexture;
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(0,0,0,0.75)");
  g.addColorStop(0.55, "rgba(0,0,0,0.35)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  sharedTexture = new THREE.CanvasTexture(canvas);
  return sharedTexture;
}

export default class BlobShadows {
  /** @param {THREE.Scene} scene @param {number} max */
  constructor(scene, max) {
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, opacity: 0.8 });
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = -2;
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.max = max;
    this.used = 0;
    this.m = new THREE.Matrix4();
    for (let i = 0; i < max; i++) this.hide(i);
    scene.add(this.mesh);
  }

  /** Shadow i at (x, z), w × d metres, turned by rotY. */
  set(i, x, z, w, d = w, rotY = 0, y = 0.03) {
    if (i >= this.max) return;
    this.m.makeRotationY(rotY).scale(new THREE.Vector3(w, 1, d)).setPosition(x, y, z);
    this.mesh.setMatrixAt(i, this.m);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  hide(i) {
    this.m.makeScale(0, 0, 0);
    this.mesh.setMatrixAt(i, this.m);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  /** Next free index (for static shadows). */
  claim() {
    return this.used < this.max ? this.used++ : -1;
  }
}
