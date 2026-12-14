// ============================================================
// ThirdPersonCamera.js — orbit camera that follows the player.
// Mouse moves yaw/pitch. Each frame a ray is cast from the
// player's head to the wanted camera spot; if a wall is in the
// way the camera snaps in front of it, then eases back out once
// the view is clear again. focus() takes the camera away from
// the player (an investigation framing an object) until release().
// ============================================================

import * as THREE from "three";
import { applyLook, cameraOffset, damp } from "./movement";

const DISTANCE = 6;
const MIN_DISTANCE = 0.8;
const HEAD_HEIGHT = 0.6; // above the capsule centre
const WALL_PADDING = 0.3;
const FOLLOW_SPEED = 12; // position smoothing
const ZOOM_OUT_SPEED = 4; // how fast it backs out after a wall

export default class ThirdPersonCamera {
  constructor(scene, camera, target, { yaw = 0, pitch = 0.35, distance = DISTANCE } = {}) {
    this.scene = scene;
    this.camera = camera;
    this.target = target; // THREE.Object3D (the player)
    this.yaw = yaw;
    this.pitch = pitch;
    this.distance = distance; // indoors uses a shorter boom
    this.currentDistance = distance;
    this.ray = scene.third.physics.add.raycaster("closest");
    this.head = new THREE.Vector3();
    this.wanted = new THREE.Vector3();
    this.snapTo(); // no swoop on the first frame
  }

  look(dx, dy, sensitivity, invertY) {
    if (dx === 0 && dy === 0) return;
    const next = applyLook({ yaw: this.yaw, pitch: this.pitch }, dx, dy, sensitivity, invertY);
    this.yaw = next.yaw;
    this.pitch = next.pitch;
  }

  /**
   * Ease to a fixed viewpoint looking at a point (both THREE.Vector3).
   * The follow camera resumes, eased, after release().
   */
  focus(position, lookAt, { rate = 4 } = {}) {
    this.focused = { position: position.clone(), lookAt: lookAt.clone(), rate };
    this.currentLook = this.currentLook ?? this.head.clone();
  }

  release() {
    this.focused = null;
  }

  /** Distance the camera can sit from the head without entering a wall. */
  clearDistance() {
    const off = cameraOffset(this.yaw, this.pitch, this.distance);
    const h = this.head;
    this.ray.setRayFromWorld(h.x, h.y, h.z);
    this.ray.setRayToWorld(h.x + off.x, h.y + off.y, h.z + off.z);
    this.ray.rayTest();
    if (!this.ray.hasHit() || this.ray.getCollisionObject() === this.target) return this.distance;
    const p = this.ray.getHitPointWorld();
    const d = Math.hypot(p.x - h.x, p.y - h.y, p.z - h.z) - WALL_PADDING;
    return Math.max(MIN_DISTANCE, d);
  }

  computeWanted(distance) {
    const t = this.target.position;
    this.head.set(t.x, t.y + HEAD_HEIGHT, t.z);
    const off = cameraOffset(this.yaw, this.pitch, distance);
    this.wanted.set(this.head.x + off.x, this.head.y + off.y, this.head.z + off.z);
  }

  snapTo() {
    this.computeWanted(this.distance);
    this.camera.position.copy(this.wanted);
    this.camera.lookAt(this.head);
  }

  update(dt) {
    if (this.focused) {
      const t = damp(this.focused.rate, dt);
      this.camera.position.lerp(this.focused.position, t);
      this.currentLook.lerp(this.focused.lookAt, t);
      this.camera.lookAt(this.currentLook);
      return;
    }
    // Head position first (clearDistance casts from it).
    this.computeWanted(this.currentDistance);
    const allowed = this.clearDistance();

    if (allowed < this.currentDistance) {
      this.currentDistance = allowed; // pull in instantly: never show the inside of a wall
    } else {
      this.currentDistance += (allowed - this.currentDistance) * damp(ZOOM_OUT_SPEED, dt);
    }

    this.computeWanted(this.currentDistance);
    // Follow smoothly, but never lag behind into a wall.
    if (allowed < this.distance) this.camera.position.copy(this.wanted);
    else this.camera.position.lerp(this.wanted, damp(FOLLOW_SPEED, dt));
    if (this.currentLook) {
      // Coming back from a focus: ease the look point back to the head.
      this.currentLook.lerp(this.head, damp(6, dt));
      if (this.currentLook.distanceToSquared(this.head) < 1e-4) this.currentLook = null;
    }
    this.camera.lookAt(this.currentLook ?? this.head);
  }

  destroy() {
    this.ray?.destroy();
  }
}
