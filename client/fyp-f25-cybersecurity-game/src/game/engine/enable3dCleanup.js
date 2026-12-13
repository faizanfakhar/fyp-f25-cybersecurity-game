// ============================================================
// enable3dCleanup.js — undo what Enable3D 0.26.1 leaves behind
// when a Scene3D shuts down. Its own shutdown handler only deletes
// the `third` object; measured over 15 door transitions (sprint-4)
// the leftovers grew the JS heap by ~350 MB and the Ammo heap by
// 64 MB. Per scene start it leaves:
//   - a 'postupdate' listener on the scene's event emitter, which
//     Phaser reuses across restarts (keeps the old world alive)
//   - a window-resize listener on the game's ScaleManager
//   - a <style> tag in <head>
//   - the WebGLRenderer (never disposed)
//   - the Ammo physics world, bodies and shapes (no destroy API)
//   - the physics debug drawer: Ammo's wrapper cache keeps it, and
//     with it two 12 MB Float32Arrays, alive forever (~24 MB/scene)
// ============================================================

import { unregisterRenderer } from "./rendererRegistry";
import { disposeTree } from "../scenes/kit/props";

const enable3dStyles = () =>
  [...document.head.querySelectorAll("style")].filter((el) => el.textContent.includes("#enable3d-three-canvas"));

/**
 * Build the Ammo world ourselves (Enable3D's `setupPhysicsWorld` hook) so
 * every part can be freed later: Enable3D keeps no handle on the
 * collision configuration or solver, whose pools are megabytes each.
 */
export function createPhysicsWorld(parts, gravity = { x: 0, y: -9.81, z: 0 }) {
  const Ammo = globalThis.Ammo;
  parts.config = new Ammo.btDefaultCollisionConfiguration();
  parts.dispatcher = new Ammo.btCollisionDispatcher(parts.config);
  parts.broadphase = new Ammo.btDbvtBroadphase();
  parts.solver = new Ammo.btSequentialImpulseConstraintSolver();
  parts.world = new Ammo.btDiscreteDynamicsWorld(parts.dispatcher, parts.broadphase, parts.solver, parts.config);
  const g = new Ammo.btVector3(gravity.x, gravity.y, gravity.z);
  parts.world.setGravity(g);
  Ammo.destroy(g);
  return parts.world;
}

/**
 * Run Enable3D setup and record what it adds. `setup(config)` must pass
 * `config` (merged into its own options) to accessThirdDimension.
 */
export function captureEnable3dSetup(scene, setup) {
  const before = {
    postupdate: new Set(scene.events.listeners("postupdate")),
    resize: new Set(scene.scale.listeners("resize")),
    styles: new Set(enable3dStyles()),
  };
  const ammoParts = {};
  setup({ setupPhysicsWorld: () => createPhysicsWorld(ammoParts) });
  return {
    ammoParts,
    postupdate: scene.events.listeners("postupdate").filter((fn) => !before.postupdate.has(fn)),
    resize: scene.scale.listeners("resize").filter((fn) => !before.resize.has(fn)),
    styles: enable3dStyles().filter((el) => !before.styles.has(el)),
    renderer: scene.third.renderer,
    physics: scene.third.physics,
    threeScene: scene.third.scene,
  };
}

const safeDestroy = (Ammo, obj) => {
  if (!obj) return;
  try {
    Ammo.destroy(obj);
  } catch {
    /* already gone */
  }
};

/** Free an Ammo world built by createPhysicsWorld: bodies, drawer, world. */
export function destroyAmmoPhysics(physics, parts = {}) {
  const Ammo = globalThis.Ammo;
  const world = physics?.physicsWorld;
  if (!Ammo?.destroy || !world) return;
  for (const obj of physics.rigidBodies ?? []) {
    const body = obj?.body?.ammo;
    if (!body) continue;
    try {
      world.removeRigidBody(body);
      const motion = body.getMotionState();
      const shape = body.getCollisionShape();
      Ammo.destroy(body);
      if (motion) Ammo.destroy(motion);
      if (shape) Ammo.destroy(shape);
    } catch {
      /* already gone */
    }
  }
  physics.rigidBodies.length = 0;

  const drawer = physics.debugDrawer;
  if (drawer) {
    drawer.geometry?.dispose();
    drawer.mesh?.material?.dispose();
    // Drops it from Ammo's wrapper cache, which is what kept it alive.
    safeDestroy(Ammo, drawer.debugDrawer);
    drawer.debugDrawer = drawer.geometry = drawer.mesh = null;
  }

  // World first, then the parts it was built from.
  safeDestroy(Ammo, world);
  if (parts.world === world) {
    for (const key of ["solver", "broadphase", "dispatcher", "config"]) safeDestroy(Ammo, parts[key]);
  }
  safeDestroy(Ammo, physics.worldTransform);
  physics.physicsWorld = physics.debugDrawer = null;
}

/** Undo everything captureEnable3dSetup recorded. Safe to call twice. */
export function releaseEnable3d(scene, captured) {
  if (!captured || captured.released) return;
  captured.released = true;
  for (const fn of captured.postupdate) scene.events.off("postupdate", fn);
  for (const fn of captured.resize) scene.scale.off("resize", fn);
  for (const el of captured.styles) el.remove();
  if (captured.threeScene) disposeTree(captured.threeScene);
  destroyAmmoPhysics(captured.physics, captured.ammoParts);
  // The WebGL context is shared by every scene's renderer: dispose
  // this renderer's resources, but never lose the context here.
  captured.renderer?.dispose();
  unregisterRenderer(scene.game, captured.renderer);
}
