// ============================================================
// ammo.js — load ammo.js (Bullet physics, WebAssembly) once per
// page. Files are served from public/lib/ammo/ (copied from the
// official enable3d-phaser-project-template). Enable3D's
// PhysicsLoader injects <script src=".../ammo.wasm.js"> (or the
// asm.js fallback) and resolves when the module is ready.
// Later game mounts reuse the same promise.
// ============================================================

import { PhysicsLoader } from "@enable3d/phaser-extension";

export const AMMO_PATH = `${import.meta.env.BASE_URL}lib/ammo`.replace(/\/{2,}/g, "/");

let ammoPromise = null;

export function loadAmmo() {
  if (!ammoPromise) {
    ammoPromise = new Promise((resolve, reject) => {
      const onError = (e) => {
        if (String(e?.message || "").includes("ammo")) reject(new Error("Physics engine failed to load"));
      };
      window.addEventListener("error", onError, { once: true });
      try {
        PhysicsLoader(AMMO_PATH, () => {
          window.removeEventListener("error", onError);
          resolve();
        });
      } catch (err) {
        reject(err);
      }
    }).catch((err) => {
      ammoPromise = null; // allow a retry on the next mount
      throw err;
    });
  }
  return ammoPromise;
}
