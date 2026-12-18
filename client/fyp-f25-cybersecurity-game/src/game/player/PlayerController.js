// ============================================================
// PlayerController.js — capsule physics body + the rigged CC0
// character (idle / walk / run blended by speed), or a capsule
// placeholder when the model is missing. WASD moves relative to
// the camera, Shift runs, Space jumps when grounded.
// ============================================================

import * as THREE from "three";
import { ExtendedObject3D } from "@enable3d/phaser-extension";
import {
  moveVelocity,
  stickVelocity,
  facingAngle,
  lerpAngle,
  damp,
  JUMP_VELOCITY,
  WALK_SPEED,
  RUN_SPEED,
} from "./movement";
import { cloneModel } from "../assets/ModelLibrary";
import { MODEL } from "../assets/manifest";
import CharacterAnimator from "../assets/CharacterAnimator";

export const PLAYER_RADIUS = 0.35;
export const PLAYER_HEIGHT = 1.0; // cylinder part; total = height + 2r = 1.7 m
const HALF_TOTAL = PLAYER_HEIGHT / 2 + PLAYER_RADIUS;
const GROUND_RAY_EXTRA = 0.15;
const TURN_SPEED = 14;

export default class PlayerController {
  /**
   * @param {import('@enable3d/phaser-extension').Scene3D} scene
   * @param {{x:number,y:number,z:number}} spawn
   */
  constructor(scene, spawn) {
    this.scene = scene;
    this.third = scene.third;
    this.grounded = false;

    this.object = new ExtendedObject3D();
    this.object.name = "player";
    this.object.position.set(spawn.x, spawn.y, spawn.z);
    this.object.add(this.buildCharacter() ?? this.buildMesh());
    // Face away from the camera at spawn (camera yaw 0 looks along -Z).
    this.visual.rotation.y = (spawn.yaw ?? 0) + Math.PI;
    this.third.add.existing(this.object);

    this.third.physics.add.existing(this.object, {
      shape: "capsule",
      radius: PLAYER_RADIUS,
      height: PLAYER_HEIGHT,
      mass: 70,
    });
    const body = this.object.body;
    body.setAngularFactor(0, 0, 0); // never tip over
    body.setFriction(0); // velocity is set directly; friction would fight it
    body.setDamping(0, 0);
    body.setCcdMotionThreshold(0.5);
    body.setCcdSweptSphereRadius(PLAYER_RADIUS * 0.8);

    this.groundRay = this.third.physics.add.raycaster("closest");
  }

  /** The rigged model, feet on the floor, or null to use the placeholder. */
  buildCharacter() {
    const model = cloneModel(MODEL.player);
    if (!model) return null;
    const animator = new CharacterAnimator(model, { walk: WALK_SPEED, run: RUN_SPEED });
    if (!animator.ok) {
      animator.destroy();
      return null;
    }
    model.position.y = -HALF_TOTAL; // the physics object's origin is the capsule centre
    this.animator = animator;
    this.visual = model;
    return model;
  }

  buildMesh() {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshLambertMaterial({ color: 0x2f80ed });
    const capsule = new THREE.Mesh(
      new THREE.CapsuleGeometry(PLAYER_RADIUS, PLAYER_HEIGHT, 4, 12),
      bodyMat,
    );
    capsule.castShadow = true;
    group.add(capsule);

    // A visor on the front so you can see which way the player faces (+Z).
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 0.14, 0.12),
      new THREE.MeshLambertMaterial({ color: 0x111827 }),
    );
    visor.position.set(0, 0.45, PLAYER_RADIUS - 0.02);
    group.add(visor);
    this.visual = group;
    return group;
  }

  get position() {
    return this.object.position;
  }

  /** Unit vector the character faces on the XZ plane. */
  get facing() {
    const a = this.visual.rotation.y;
    return { x: Math.sin(a), z: Math.cos(a) };
  }

  /** Horizontal speed, m/s (drives idle/walk/run blending). */
  get speed() {
    const v = this.object.body.velocity;
    return Math.hypot(v.x, v.z);
  }

  checkGrounded() {
    const p = this.object.position;
    this.groundRay.setRayFromWorld(p.x, p.y, p.z);
    this.groundRay.setRayToWorld(p.x, p.y - HALF_TOTAL - GROUND_RAY_EXTRA, p.z);
    this.groundRay.rayTest();
    if (!this.groundRay.hasHit()) return false;
    return this.groundRay.getCollisionObject() !== this.object;
  }

  /**
   * @param {number} dt seconds
   * @param {{ keys: object, stick?: object, jump: boolean, active: boolean }} input
   *   stick: the touch joystick (Phase 9); it wins while it is pushed
   * @param {number} cameraYaw
   */
  update(dt, input, cameraYaw) {
    const body = this.object.body;
    this.grounded = this.checkGrounded();
    const vy = body.velocity.y;

    if (!input.active) {
      body.setVelocity(0, vy, 0);
      this.animator?.update(dt, 0);
      return;
    }

    const v = input.stick?.magnitude > 0 ? stickVelocity(input.stick, cameraYaw) : moveVelocity(input.keys, cameraYaw, input.keys.run);
    let nextVy = vy;
    if (input.jump && this.grounded) nextVy = JUMP_VELOCITY;
    body.setVelocity(v.x, nextVy, v.z);

    if (v.x !== 0 || v.z !== 0) {
      const target = facingAngle(v);
      this.visual.rotation.y = lerpAngle(this.visual.rotation.y, target, damp(TURN_SPEED, dt));
    }
    // The requested speed: steadier than the body's, which jitters on contact.
    this.animator?.update(dt, Math.hypot(v.x, v.z));
  }

  /** Teleport (respawn). */
  teleport({ x, y, z }) {
    const body = this.object.body;
    body.setCollisionFlags(2); // kinematic for one step
    this.object.position.set(x, y, z);
    body.needUpdate = true;
    body.once.update(() => {
      body.setCollisionFlags(0);
      body.setVelocity(0, 0, 0);
    });
  }

  destroy() {
    this.animator?.destroy();
    this.groundRay?.destroy();
  }
}
