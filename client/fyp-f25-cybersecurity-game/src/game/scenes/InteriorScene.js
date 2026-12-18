// ============================================================
// InteriorScene.js — base for the 6 enterable buildings. Builds
// a room shell (floor, walls with colliders, a doorway in the
// front wall at +Z), the exit pad back to the street, and then
// lets the layout place furniture and interactables. Furniture
// that has a CC0 model (PREFAB_MODELS) is drawn instanced from
// it; everything else, and any model that failed, is merged
// placeholder geometry. Standing staff are rigged characters.
//
// Room space: centred on the origin, floor at y = 0, the front
// wall (with the street door) at z = +depth/2.
// ============================================================

import WorldScene from "./WorldScene";
import * as THREE from "three";
import { StaticBatch, makeLabel } from "./kit/props";
import { DESK, CHAIR, MONITOR, LAPTOP, SOFA, BED, SHELF, PLANT, PERSON } from "./kit/prefabs";
import { cloneModel, hasModel, getModel, instancedModel } from "../assets/ModelLibrary";
import { MODEL } from "../assets/manifest";
import CharacterAnimator from "../assets/CharacterAnimator";
import { locationById, doorPosition } from "./cityLayout";
import { exitSpawn } from "../systems/transitions";
import { followStep } from "../systems/npc";
import { setObjective } from "../store/bridge";
import { startHum } from "../systems/ambience";
import EventBus from "../engine/EventBus";
import { EVENTS } from "../engine/events";
import { dressRoom } from "./interiors/shell";
import SignAtlas from "./city/signs";

const WALL_T = 0.3;

/** Placeholder prefab → the CC0 model that replaces it. */
const PREFAB_MODELS = new Map([
  [DESK, MODEL.desk],
  [CHAIR, MODEL.chair],
  [MONITOR, MODEL.monitor],
  [LAPTOP, MODEL.laptop],
  [SOFA, MODEL.sofa],
  [BED, MODEL.bed],
  [SHELF, MODEL.shelf],
  [PLANT, MODEL.plant],
]);
const DOOR_W = 2.4;

/**
 * @typedef {{ id: string, size: { w: number, d: number, h: number },
 *   floor: number, wall: number, trim?: number, sky?: number,
 *   objective: string,
 *   build: (api: object) => void }} InteriorLayout  (api: see api())
 */

export default class InteriorScene extends WorldScene {
  /** @param {string} key @param {InteriorLayout} layout */
  constructor(key, layout) {
    super(key);
    this.layout = layout;
    this.indoor = true;
    this.sky = layout.sky ?? 0x1e293b;
    this.fogNear = 60;
    const loc = locationById(layout.id);
    this.location = { id: layout.id, name: loc?.name ?? layout.id };
    const { d } = layout.size;
    this.defaultSpawn = { x: 0, y: 1.2, z: d / 2 - 2.6, yaw: 0 };
  }

  buildWorld() {
    const { w, d, h } = this.layout.size;
    const L = this.layout;

    // Shell: floor and walls are physics boxes (the camera ray hits them).
    const dress = dressRoom(L, { wallT: WALL_T, doorW: DOOR_W });
    const wall = dress.wallLook;
    this.addSolid(0, -0.25, 0, w + 2, 0.5, d + 2, dress.floorLook, { shadow: false });
    this.addSolid(0, h / 2, -d / 2, w, h, WALL_T, wall); // back
    this.addSolid(-w / 2, h / 2, 0, WALL_T, h, d, wall); // left
    this.addSolid(w / 2, h / 2, 0, WALL_T, h, d, wall); // right
    const side = (w - DOOR_W) / 2;
    this.addSolid(-(DOOR_W / 2 + side / 2), h / 2, d / 2, side, h, WALL_T, wall); // front, left of door
    this.addSolid(DOOR_W / 2 + side / 2, h / 2, d / 2, side, h, WALL_T, wall); // front, right of door
    this.addSolid(0, (h + 2.6) / 2, d / 2, DOOR_W, h - 2.6, WALL_T, wall); // lintel
    // Invisible plug just outside the doorway: the camera's wall ray hits
    // it, so the camera stays inside instead of looking in from the street.
    // It sits beyond the exit pad, so the player still reaches the pad.
    this.addCollider(0, 1.3, d / 2 + 0.35, DOOR_W, 2.6, 0.3);

    const batch = new StaticBatch();
    // Room dressing, and the doorway (bright street light just outside).
    batch.add(dress.parts);
    batch.add([{ shape: "box", size: [DOOR_W, 2.6, 0.1], at: [0, 1.3, d / 2 + 0.25], color: 0xdfe8ef, emissive: 0xcfe0ee, glow: 0.8 }]);
    this.third.scene.add(new StaticBatch().add(dress.ceiling).build({ castShadow: false }));
    for (const l of dress.lights) {
      const light = new THREE.PointLight(l.color, 9, Math.max(w, d) * 1.1, 2);
      light.position.set(l.x, l.y, l.z);
      this.third.scene.add(light);
    }
    const atlas = new SignAtlas();
    for (const sg of dress.signs) {
      atlas.add(sg, new THREE.Matrix4().compose(new THREE.Vector3(...sg.at), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), sg.rotY), new THREE.Vector3(1, 1, 1)));
    }
    const signs = atlas.build();
    if (signs) this.third.scene.add(signs);

    this.addDoor({
      id: "exit",
      x: 0,
      z: d / 2 - 0.9,
      color: 0x22c55e,
      onEnter: () => this.leaveBuilding(),
    });

    const modelPlaces = new Map(); // model key → places
    L.build(this.api(batch, modelPlaces));
    for (const [key, places] of modelPlaces) {
      const group = instancedModel(key, places);
      if (group) this.third.scene.add(group);
      else for (const p of places) batch.add(p.prefab, p);
    }
    this.third.scene.add(batch.build());
    setObjective(L.objective);
    // Background sound (the Power Plant hums); stopped with the scene.
    if (L.ambience === "hum") {
      const stop = startHum();
      this.animated.push({ update: () => {}, destroy: stop });
    }
  }

  /** Small helper surface the layouts use. */
  api(batch, modelPlaces) {
    return {
      size: this.layout.size,
      /** Static prop, optional collider footprint [w, h, d] (unrotated). */
      place: (prefab, x, z, rotY = 0, { y = 0, collide = null, scale = 1 } = {}) => {
        const key = PREFAB_MODELS.get(prefab);
        const isStaff = prefab === PERSON && this.addStaff(x, y, z, rotY);
        if (!isStaff && key && getModel(key)) {
          if (!modelPlaces.has(key)) modelPlaces.set(key, []);
          modelPlaces.get(key).push({ x, y, z, rotY, scale, prefab });
        } else if (!isStaff) {
          batch.add(prefab, { x, y, z, rotY, scale });
        }
        if (collide) {
          const [cw, ch, cd] = collide;
          const turned = Math.abs(Math.sin(rotY)) > 0.7;
          this.addCollider(x, y + ch / 2, z, turned ? cd : cw, ch, turned ? cw : cd);
        }
      },
      interact: (item) => this.addInteractable({ ...item, id: `${this.layout.id}:${item.id}` }),
      collider: (x, y, z, w, h, d) => this.addCollider(x, y, z, w, h, d),
      solid: (x, y, z, w, h, d, color) => this.addSolid(x, y, z, w, h, d, color),
      /**
       * A staging prop shown only while an armed encounter lists `name` in
       * staging.show: box parts and/or a floating label at (x, y, z).
       */
      stage: (name, { parts = [], label = null, labelBg } = {}, x, y, z, rotY = 0) => {
        const group = new THREE.Group();
        if (parts.length) group.add(new StaticBatch().add(parts, { rotY }).build());
        if (label) {
          const sprite = makeLabel(label, { bg: labelBg, height: 0.32 });
          sprite.position.y = 0.35;
          group.add(sprite);
        }
        group.position.set(x, y, z);
        this.addStaging(name, group);
      },
      /**
       * A staging prop built from plain meshes that can animate while it
       * is shown: build({ THREE, makeLabel }) → { object, animate?(t, dt) }.
       * t counts seconds since the prop appeared (alarm lamps, screens
       * turning red one by one).
       */
      /**
       * A permanent object built from plain meshes (canvas screens, gauge
       * dials): build({ THREE, makeLabel }) → { object, animate?(t, dt) }.
       * Returns what build returned, so the layout can keep handles.
       */
      /** Listen to a game event for as long as this scene lives (e.g. EVENTS.INVESTIGATE_START). */
      on: (eventKey, fn) => {
        const off = EventBus.on(EVENTS[eventKey], fn);
        this.animated.push({ update: () => {}, destroy: off });
      },
      custom: (build) => {
        const built = build({ THREE, makeLabel });
        this.third.scene.add(built.object);
        if (built.animate) {
          let t = 0;
          this.animated.push({ update: (dt) => built.animate((t += dt), dt) });
        }
        return built;
      },
      stageCustom: (name, build) => {
        const { object, animate } = build({ THREE, makeLabel });
        this.addStaging(name, object);
        if (animate) this.animateWhileShown(object, animate);
      },
      /** A character who follows the player while shown (#19's tailgater). */
      stageFollower: (name, { x, z, rotY = 0, keep = 1.4, speed = 1.7, label = null }) => this.addFollower(name, { x, z, rotY, keep, speed, label }),
    };
  }

  /** Step `animate(t, dt)` every frame while `object` is visible; t restarts each time it appears. */
  animateWhileShown(object, animate) {
    let t = 0;
    this.animated.push({
      update: (dt) => {
        if (!object.visible) {
          t = 0;
          return;
        }
        t += dt;
        animate(t, dt);
      },
    });
  }

  addFollower(name, { x, z, rotY, keep, speed, label }) {
    const key = MODEL.npcs[2]; // preloaded for OfficeScene (sceneModels.js)
    const body = hasModel(key) ? cloneModel(key) : null;
    const animator = body ? new CharacterAnimator(body, { walk: 1.3, run: 6 }) : null;
    const group = new THREE.Group();
    if (body && animator?.ok) {
      group.add(body);
    } else {
      // No rigged model: a simple stand-in so the scenario still reads.
      animator?.destroy();
      const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 1.0, 4, 8), new THREE.MeshStandardMaterial({ color: 0xb45309 }));
      mesh.position.y = 0.85;
      group.add(mesh);
    }
    // A parcel in their arms makes the "delivery" obvious.
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.35, 0.4), new THREE.MeshStandardMaterial({ color: 0xc2a26b }));
    box.position.set(0, 1.0, 0.35);
    group.add(box);
    if (label) {
      const sprite = makeLabel(label, { bg: "rgba(180, 83, 9, 0.95)", height: 0.28 });
      sprite.position.y = 2.15;
      group.add(sprite);
    }
    const home = { x, z, heading: rotY };
    let state = { ...home, moving: false };
    group.position.set(x, 0, z);
    group.rotation.y = rotY;
    this.addStaging(name, group);
    this.animated.push({
      update: (dt) => {
        if (!group.visible) {
          state = { ...home, moving: false }; // back to the door for next time
          return;
        }
        const p = this.player?.position;
        if (p) state = followStep(state, { x: p.x, z: p.z }, dt, { speed, keep });
        group.position.set(state.x, 0, state.z);
        group.rotation.y = state.heading;
        if (animator?.ok) animator.update(dt, state.moving ? speed : 0);
      },
      destroy: () => animator?.destroy(),
    });
  }

  /** A member of staff idling on the spot. @returns {boolean} placed */
  addStaff(x, y, z, rotY) {
    if (!hasModel(MODEL.staff)) return false;
    const object = cloneModel(MODEL.staff);
    if (!object) return false;
    const animator = new CharacterAnimator(object, { walk: 1.3, run: 6 });
    if (!animator.ok) {
      animator.destroy();
      return false;
    }
    object.position.set(x, y, z);
    object.rotation.y = rotY;
    this.third.scene.add(object);
    this.animated.push({ update: (dt) => animator.update(dt, 0), destroy: () => animator.destroy() });
    return true;
  }

  leaveBuilding() {
    const loc = locationById(this.layout.id);
    const spawn = loc ? exitSpawn(doorPosition(loc), loc.side) : undefined;
    this.goTo("CityScene", { spawn });
  }
}
