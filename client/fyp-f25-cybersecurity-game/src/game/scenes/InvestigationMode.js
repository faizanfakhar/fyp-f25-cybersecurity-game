// ============================================================
// InvestigationMode.js — the 3D half of an Investigation (I)
// defence (GAME_PLAN §7): the camera eases to the target object,
// glowing hotspots appear on it, and clicking one flags it as
// evidence (the React panel lists the same hotspots, for touch
// and keyboard). Flags live in encounterStore; the server judges.
//
// Hotspot offsets are metres from the target's anchor (its base,
// turned by anchor.rotY); interactables without data.anchor use
// their own x/z on the floor.
// ============================================================

import * as THREE from "three";
import EventBus from "../engine/EventBus";
import { EVENTS } from "../engine/events";
import { subscribeFlags } from "../store/bridge";
import { makeLabel, disposeTree } from "./kit/props";
import { cloneModel } from "../assets/ModelLibrary";
import { MODEL } from "../assets/manifest";
import CharacterAnimator from "../assets/CharacterAnimator";
import { pulse01 } from "../systems/motion";

const IDLE = 0xfbbf24;
const FLAGGED = 0xef4444;
// Camera, in the anchor's frame: back and to the left, looking slightly
// past the object so it sits left of centre (the React panel covers the
// right) and a bystander beside it stays in view.
const VIEW = new THREE.Vector3(-1.2, 1.7, 3.4);
const LOOK = new THREE.Vector3(0.3, 1.25, 0);

/**
 * How far to frame a set of hotspot offsets: scale 1 for an ATM-sized
 * spread (~1.5 m), down to 0.4 for something hand-sized. Pure, tested.
 * @param {number[][]} offsets
 */
export function framing(offsets) {
  if (!offsets.length) return { scale: 1, centerY: LOOK.y };
  const c = [0, 1, 2].map((i) => offsets.reduce((a, o) => a + o[i], 0) / offsets.length);
  const extent = Math.max(...offsets.map((o) => Math.hypot(o[0] - c[0], o[1] - c[1], o[2] - c[2])));
  const scale = Math.min(1, Math.max(0.4, (extent * 2) / 1.5));
  return { scale, centerY: c[1] };
}

export default class InvestigationMode {
  /**
   * @param {import('./WorldScene').default} scene
   * @param {{ target: string, hotspots: { id, label, offset: number[], prop?: string }[] }} spec
   */
  constructor(scene, { target, hotspots }) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.markers = [];
    this.time = 0;

    const item = scene.interactions?.items.get(target);
    const anchor = item?.data?.anchor ?? (item ? { x: item.position.x, y: 0, z: item.position.z, rotY: 0 } : { x: 0, y: 0, z: 0, rotY: 0 });
    const frame = new THREE.Matrix4().compose(
      new THREE.Vector3(anchor.x, anchor.y ?? 0, anchor.z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), anchor.rotY ?? 0),
      new THREE.Vector3(1, 1, 1),
    );
    const toWorld = (v) => v.clone().applyMatrix4(frame);

    // Frame small objects (a parking meter) closer than big ones (an ATM):
    // scale the camera offset by how spread out the hotspots are.
    const { scale, centerY } = framing(hotspots.map((h) => h.offset));
    const view = new THREE.Vector3(VIEW.x * scale, centerY + (VIEW.y - LOOK.y) * scale, VIEW.z * scale);
    const look = new THREE.Vector3(LOOK.x * scale, centerY, 0);
    this.pickRadius = 0.12 * Math.max(scale, 0.5);

    const geometry = new THREE.SphereGeometry(0.06 * Math.max(scale, 0.5), 16, 12);
    hotspots.forEach((h, i) => {
      const pos = toWorld(new THREE.Vector3(...h.offset));
      const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: IDLE, depthTest: false, transparent: true }));
      mesh.position.copy(pos);
      mesh.renderOrder = 10;
      mesh.userData.hotspotId = h.id;
      // A number, not the label: hotspots can be a hand apart, and the
      // panel lists the same numbers with their names.
      const label = makeLabel(String(i + 1), { height: 0.09 * Math.max(scale, 0.5) });
      label.material.depthTest = false;
      label.position.set(pos.x + 0.11 * Math.max(scale, 0.5), pos.y + 0.03, pos.z);
      label.renderOrder = 10;
      this.group.add(mesh, label);
      this.markers.push(mesh);
      if (h.prop === "person") this.addPerson(pos, anchor);
    });
    scene.third.scene.add(this.group);

    // Hide the player: it stands between the camera and the object.
    this.playerWasVisible = scene.player.object.visible;
    scene.player.object.visible = false;
    scene.followCam.focus(toWorld(view), toWorld(look));

    this.raycaster = new THREE.Raycaster();
    this.onPointerDown = (e) => this.pick(e);
    scene.game.canvas.addEventListener("pointerdown", this.onPointerDown);
    this.unsubFlags = subscribeFlags((flagged) => this.paint(flagged));
  }

  /** A bystander standing under the hotspot, facing the target. */
  addPerson(pos, anchor) {
    const person = cloneModel(MODEL.npcs[0]);
    if (!person) return;
    person.position.set(pos.x, 0, pos.z);
    person.rotation.y = Math.atan2(anchor.x - pos.x, anchor.z - pos.z);
    this.group.add(person);
    this.animator = new CharacterAnimator(person, { walk: 1.3, run: 6 });
  }

  pick(e) {
    const rect = this.scene.game.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.scene.third.camera);
    // Generous hit area: test against slightly larger spheres.
    const hit = this.markers.find((m) => this.raycaster.ray.distanceToPoint(m.position) < this.pickRadius);
    if (hit) EventBus.emit(EVENTS.HOTSPOT_TOGGLE, { id: hit.userData.hotspotId });
  }

  paint(flagged) {
    for (const m of this.markers) m.material.color.setHex(flagged.includes(m.userData.hotspotId) ? FLAGGED : IDLE);
  }

  update(dt) {
    this.time += dt;
    const s = 1 + (pulse01(this.time, 5) - 0.5) * 0.36;
    for (const m of this.markers) m.scale.setScalar(s);
    this.animator?.update(dt, 0);
  }

  destroy() {
    this.scene.game.canvas?.removeEventListener("pointerdown", this.onPointerDown);
    this.unsubFlags?.();
    this.animator?.destroy();
    this.group.removeFromParent();
    // Markers and labels only: the bystander shares cached model data.
    this.markers[0]?.geometry.dispose();
    for (const m of this.markers) m.material.dispose();
    for (const c of this.group.children) if (c.isSprite) disposeTree(c);
    if (this.scene.player) this.scene.player.object.visible = this.playerWasVisible;
    this.scene.followCam?.release();
  }
}
