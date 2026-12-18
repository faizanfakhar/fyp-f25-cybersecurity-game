// ============================================================
// CityScene.js — "The Street": the 7 building exteriors along
// one road, street furniture, ambient NPCs and the doors into
// every interior. All shared player / door / interaction logic
// is in WorldScene. Repeated props are instanced CC0 models
// (docs/ASSETS.md); any model that is missing falls back to the
// prop-kit placeholder. Buildings stay blockouts for now.
// ============================================================

import * as THREE from "three";
import WorldScene from "./WorldScene";
import {
  STREET,
  LOCATIONS,
  SPAWN,
  LAMP_XS,
  doorPosition,
  locationById,
} from "./cityLayout";
import { StaticBatch, addInstanced, makeLabel } from "./kit/props";
import {
  BENCH,
  CAR,
  ATM,
  PARKING_METER,
  CAFE_TABLE,
  UMBRELLA,
  BIN,
  PERSON,
} from "./kit/prefabs";
import { getUnlocked, subscribeUnlocked, setObjective } from "../store/bridge";
import { resolveDoor } from "../systems/transitions";
import { introShots } from "../systems/tutorial";
import { createNpc, stepNpc, isCulled, pavementLoop } from "../systems/npc";
import { occludingCanopies } from "../player/occlusion";
import { cloneModel, getManifest, instancedModel } from "../assets/ModelLibrary";
import { MODEL, splitByVariant } from "../assets/manifest";
import CharacterAnimator from "../assets/CharacterAnimator";
import { material as makeMaterial } from "../render/materials";
import {
  FRONT_Z, BOUNDS, CROSSINGS, PARKED_CARS, CAR_KERB_Z, frontageLots, signalPoles, bodyCenter,
} from "./city/cityPlan";
import { buildFacade, bodyLook, LOCATION_STYLE, LOOK } from "./city/facades";
import { groundParts, markingParts, drainParts, LAMP, SIGNAL_POLE, SIGNAL_LENSES, BOLLARD, TREE, TREE_CANOPY, SIGN_POST, lampPlaces, bollardPlaces, signposts } from "./city/street";
import { registerBackgroundMaterials, backgroundParts } from "./city/background";
import SignAtlas from "./city/signs";

const NORTH_LANES = [-6.8, -8.8];
const SOUTH_LANES = [6.8, 8.8];
const ATM_SPOT = { x: 21, z: -11.4 };
const METER_SPOT = { x: -31, z: 5.6 };
const USB_SPOT = { x: -36.2, z: -7.4 }; // on the pavement outside the café
const WIFI_SIGN = { x: -49.5, z: -11.7 }; // on the café's front wall
/** Traffic-light cycle (s): green, amber, red. Slow, never flashing. */
const SIGNAL_CYCLE = [10, 2.5, 9];

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _one = new THREE.Vector3(1, 1, 1);
const _y = new THREE.Vector3(0, 1, 0);

/** World matrix of a point given in a building's local frame. */
function placeMatrix(place, local, localRotY = 0) {
  const world = new THREE.Matrix4().compose(_p.set(place.x, 0, place.z), _q.setFromAxisAngle(_y, place.rotY), _one);
  return world.multiply(_m.compose(_p.set(...local), _q.setFromAxisAngle(_y, localRotY), _one));
}

export default class CityScene extends WorldScene {
  constructor() {
    super("CityScene");
    this.location = { id: "street", name: "The Street" };
    this.defaultSpawn = SPAWN;
    this.blobCount = 24; // player, NPCs, parked cars (when shadow maps are off)
  }

  buildWorld() {
    registerBackgroundMaterials();
    this.signAtlas = new SignAtlas();
    this.buildGround();
    this.buildBuildings();
    this.buildLamps();
    this.buildStreetProps();
    this.buildNpcs();
    this.buildBounds();
    const signs = this.signAtlas.build();
    if (signs) this.third.scene.add(signs);
    setObjective("Explore the street, then head home.");
  }

  // ── Ground ─────────────────────────────────────────────────
  buildGround() {
    // Walkable floor: one invisible collider, top at y = 0.
    this.addCollider(0, -0.5, 0, STREET.length + 120, 1, BOUNDS.z * 2 + 40);
    const batch = new StaticBatch().add(groundParts()).add(markingParts()).add(drainParts());
    this.third.scene.add(batch.build({ castShadow: false }));
    const far = this.quality.id !== "phone";
    this.third.scene.add(new StaticBatch().add(backgroundParts({ far })).build({ castShadow: false }));
  }

  // ── Buildings: the seven locations + filler frontage ───────
  buildBuildings() {
    const batch = new StaticBatch();
    this.lockSigns = new Map();
    const placeOf = (x, side) => ({ x, z: side * FRONT_Z, rotY: side > 0 ? Math.PI : 0 });
    const addBuilding = (spec, place) => {
      const { W, D, H } = { W: spec.width, D: spec.depth, H: spec.height };
      batch.add([{ shape: "box", size: [W, H, D], at: [0, H / 2, -D / 2], ...bodyLook(spec.style, spec.tint) }], place);
      const f = buildFacade(spec);
      batch.add(f.parts, place);
      // Body collider (world axis-aligned: rotY is 0 or π).
      const c = bodyCenter(place.x, Math.sign(place.z), D);
      this.addCollider(c.x, H / 2, c.z, W, H, D);
      for (const c of f.colliders) {
        const p = new THREE.Vector3(c.x, c.y, c.z).applyMatrix4(placeMatrix(place, [0, 0, 0]));
        this.addCollider(p.x, p.y, p.z, c.w, c.h, c.d);
      }
      for (const s of f.signs) this.signAtlas.add(s, placeMatrix(place, s.at, s.rotY));
      return f;
    };

    for (const loc of LOCATIONS) {
      const place = placeOf(loc.x, loc.side);
      addBuilding({ style: LOCATION_STYLE[loc.id], width: loc.width, depth: loc.depth, height: loc.height, name: loc.name, tint: 0, seed: loc.x + 500 }, place);
      if (loc.id === "home") this.signAtlas.add({ text: "🏠 Home", width: 1.3, height: 0.42, style: "door" }, placeMatrix(place, [1.7, 2.2, 0.12]));

      if (loc.sceneKey) {
        const d = doorPosition(loc);
        const out = -loc.side;
        this.addDoor({ id: `door:${loc.id}`, x: d.x, z: d.z + out * 1.6, onEnter: () => this.enterBuilding(loc) });
        // Locked: a closed roller shutter over the doorway and a sign.
        const lock = new THREE.Group();
        lock.add(
          new StaticBatch()
            .add([
              { shape: "box", size: [2.8, 2.9, 0.08], at: [0, 1.45, 0.22], ...LOOK.shutter },
              { shape: "box", size: [3.0, 0.35, 0.36], at: [0, 3.05, 0.2], ...LOOK.metal },
            ], place)
            .build(),
        );
        const sign = makeLabel("🔒 Locked", { bg: "rgba(127, 29, 29, 0.92)", height: 0.42 });
        sign.position.set(d.x, 1.7, d.z + out * 0.45);
        lock.add(sign);
        this.third.scene.add(lock);
        this.lockSigns.set(loc.id, lock);
      }
    }

    for (const lot of frontageLots()) addBuilding({ ...lot, seed: Math.round(lot.x * 10) + 3 }, placeOf(lot.x, lot.side));
    this.third.scene.add(batch.build());

    const refreshLocks = (unlocked) => {
      for (const [id, group] of this.lockSigns) group.visible = !unlocked.includes(id);
    };
    refreshLocks(getUnlocked());
    this.cleanupsWorld = [subscribeUnlocked(refreshLocks)];
    this.events.once("shutdown", () => this.cleanupsWorld.forEach((u) => u()));
  }

  enterBuilding(loc) {
    const r = resolveDoor(loc, getUnlocked());
    if (r.type === "locked") this.lockedDoor(r.message);
    else if (r.type === "enter") this.goTo(r.sceneKey);
  }

  // ── Lamps, signals, bollards, signposts ───────────────────
  buildLamps() {
    const lamps = lampPlaces();
    for (const l of lamps) this.addCollider(l.x, 3, l.z, 0.3, 6, 0.3);
    this.third.scene.add(addInstanced(LAMP, lamps));

    const poles = signalPoles();
    this.third.scene.add(addInstanced(SIGNAL_POLE, poles));
    for (const p of poles) this.addCollider(p.x, 1.8, p.z, 0.3, 3.6, 0.3);
    // Lenses: one instanced mesh per colour, lit by phase.
    const lensGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.06, 14).rotateX(Math.PI / 2);
    this.signalMats = [0xff2a1a, 0xffb000, 0x22e06a].map((c) => makeMaterial({ color: 0x151515, emissive: c, glow: 0.05, rough: 0.3 }).clone());
    SIGNAL_LENSES.forEach((offset, i) => {
      const mesh = new THREE.InstancedMesh(lensGeo, this.signalMats[i], poles.length);
      poles.forEach((p, k) => mesh.setMatrixAt(k, placeMatrix(p, offset)));
      this.third.scene.add(mesh);
    });
    this.signalTime = 0;

    this.third.scene.add(addInstanced(BOLLARD, bollardPlaces()));
    const posts = signposts();
    this.third.scene.add(addInstanced(SIGN_POST, posts));
    for (const post of posts) this.signAtlas.add(post.sign, placeMatrix(post, [0, 2.45, 0.05]));
  }

  stepSignals(dt) {
    if (!this.signalMats) return;
    const total = SIGNAL_CYCLE.reduce((a, b) => a + b, 0);
    this.signalTime = (this.signalTime + dt) % total;
    const phase = this.signalTime < SIGNAL_CYCLE[0] ? 2 : this.signalTime < SIGNAL_CYCLE[0] + SIGNAL_CYCLE[1] ? 1 : 0;
    this.signalMats.forEach((m, i) => (m.emissiveIntensity = i === phase ? 2.2 : 0.04));
  }

  /**
   * Instanced CC0 model at every place, or the placeholder prefab.
   * keys: one model key or a list of variants (spread over places).
   */
  addProps(keys, places, prefab) {
    const list = Array.isArray(keys) ? keys : [keys];
    const groups = splitByVariant(getManifest(), list, places);
    const built = [...groups].map(([key, ps]) => instancedModel(key, ps));
    if (groups.size && built.every(Boolean)) {
      built.forEach((g) => this.third.scene.add(g));
      return true;
    }
    this.third.scene.add(addInstanced(prefab, places));
    return false;
  }

  // ── Street furniture ───────────────────────────────────────
  buildStreetProps() {
    // Street trees in pits along the kerb, clear of lamps, crossings and posts.
    const blocked = [...LAMP_XS, METER_SPOT.x, ...signposts().map((p) => p.x), ...signalPoles().map((p) => p.x)];
    const trees = [];
    for (let x = -114; x <= 114; x += 12) {
      for (const side of [-1, 1]) {
        const tx = x + (side > 0 ? 6 : 0);
        if (blocked.some((b) => Math.abs(b - tx) < 2.6) || CROSSINGS.some((c) => Math.abs(c - tx) < 5)) continue;
        trees.push({ x: tx, z: side * 6.05, rotY: tx * 0.7, scale: 0.85 + (Math.abs(tx * 7) % 3) * 0.08 });
      }
    }
    this.third.scene.add(addInstanced(TREE, trees));
    for (const t of trees) this.addCollider(t.x, 1, t.z, 0.4, 2, 0.4);
    this.buildCanopies(trees);

    // Benches facing the road.
    const benches = [-82, -58, -20, 8, 38, 64].map((x, i) => {
      const side = i % 2 === 0 ? 1 : -1;
      return { x, z: side * 9.2, rotY: side > 0 ? Math.PI : 0 };
    });
    this.addProps(MODEL.bench, benches, BENCH);
    for (const b of benches) this.addCollider(b.x, 0.5, b.z, 1.0, 1, 0.5);

    // Parked cars along both kerbs, in everyday paint colours.
    const colors = [0xe8e8e8, 0x9aa3ab, 0x1c1f23, 0x7a1f2b, 0x2a3f66, 0xd8d2c4, 0x4b5257, 0xb8b2a6];
    const cars = PARKED_CARS.map((c, i) => ({ x: c.x, z: c.side * CAR_KERB_Z, rotY: c.side > 0 ? -Math.PI / 2 : Math.PI / 2, color: colors[i % colors.length] }));
    this.addProps(MODEL.cars, cars, CAR);
    for (const c of cars) {
      this.addCollider(c.x, 0.8, c.z, 4.4, 1.6, 2.2);
      const i = this.blobs?.claim() ?? -1;
      if (i >= 0) this.blobs.set(i, c.x, c.z, 4.8, 2.4);
    }

    // Bins.
    const bins = [-66, -36, 0, 30, 70].map((x, i) => ({ x: x + 3, z: (i % 2 ? -1 : 1) * 9.6 }));
    this.addProps(MODEL.bin, bins, BIN);

    // Cafe terrace in front of the Daily Grind (north side, x = -45).
    const tables = [-51.5, -48.5, -41.5, -38.5].map((x) => ({ x, z: -9.4 }));
    this.addProps(MODEL.cafeTable, tables, CAFE_TABLE);
    // Canvas parasols in the café's colours (cream and deep green).
    this.third.scene.add(addInstanced(UMBRELLA, tables.map((t, i) => ({ ...t, color: i % 2 ? 0x2f5d50 : 0xe9e1cf }))));
    for (const t of tables) this.addCollider(t.x, 0.4, t.z, 1.6, 0.8, 0.8);

    // One-off props: ATM by SecureBank, parking meter, a USB stick.
    const once = new StaticBatch();
    once.add(ATM, { x: ATM_SPOT.x, z: ATM_SPOT.z, rotY: 0 });
    once.add(PARKING_METER, { x: METER_SPOT.x, z: METER_SPOT.z, rotY: Math.PI });
    this.third.scene.add(once.build());
    this.addCollider(ATM_SPOT.x, 1, ATM_SPOT.z, 1, 2, 0.7);
    this.addCollider(METER_SPOT.x, 0.7, METER_SPOT.z, 0.3, 1.4, 0.3);

    this.buildStagingProps();

    this.addInteractable({
      id: "street:atm", label: "ATM", x: ATM_SPOT.x, z: ATM_SPOT.z + 0.9, radius: 1.6,
      data: {
        description: "A SecureBank ATM. Check the card slot and keypad before you use any machine.",
        anchor: { x: ATM_SPOT.x, y: 0, z: ATM_SPOT.z, rotY: 0 }, // investigation hotspots are relative to this
      },
    });
    this.addInteractable({
      id: "street:parking-meter", label: "parking meter", x: METER_SPOT.x, z: METER_SPOT.z - 0.7, radius: 1.5,
      data: {
        description: "A parking meter. Pay with coins, a card or the council's parking app.",
        anchor: { x: METER_SPOT.x, y: 0, z: METER_SPOT.z, rotY: Math.PI },
      },
    });
    this.addInteractable({
      id: "street:usb", label: "USB stick", verb: "Pick up", x: USB_SPOT.x, y: 0.4, z: USB_SPOT.z, radius: 1.4,
      data: { description: "A USB stick on the pavement." },
    });
    this.addInteractable({
      id: "street:cafe-wifi", label: "café Wi-Fi sign", verb: "Read", x: WIFI_SIGN.x, z: WIFI_SIGN.z + 1.3, radius: 1.7,
      data: { description: "\"Free Wi-Fi for customers: ask at the counter for the network and password.\"" },
    });
  }

  /** Camera shots for the new-player intro (systems/tutorial.js). */
  introShots() {
    return introShots(doorPosition(locationById("home")));
  }

  /**
   * Props that appear only while a Street scenario is armed (staging.show):
   * the dropped USB stick, the QR sticker on the meter, the ATM skimmer and
   * the man who lingers behind you at the ATM. The Wi-Fi sign is always up.
   */
  buildStagingProps() {
    const batch = (parts, place) => new StaticBatch().add(parts, place).build();

    // USB stick lying on the pavement, with a paper label.
    this.addStaging(
      "usb-stick",
      batch(
        [
          { shape: "box", size: [0.16, 0.04, 0.06], at: [0, 0.02, 0], color: 0x1d4ed8 },
          { shape: "box", size: [0.05, 0.03, 0.045], at: [0.1, 0.02, 0], color: 0xcbd5e1 },
          { shape: "box", size: [0.09, 0.005, 0.05], at: [-0.01, 0.043, 0], color: 0xfef3c7 },
          // A faint glint on the paving so the player notices it.
          { shape: "cyl", size: [0.16, 0.16, 0.004], at: [0, 0.002, 0], color: 0xfde68a, emissive: 0x854d0e },
        ],
        { x: USB_SPOT.x, z: USB_SPOT.z, rotY: 0.6, scale: 2.4 },
      ),
      { interactIds: ["street:usb"] },
    );

    // QR sticker slapped over the meter's front (the meter faces the road, -Z).
    this.addStaging(
      "qr-sticker",
      batch(
        [
          { shape: "box", size: [0.15, 0.15, 0.008], at: [0.03, 1.27, 0.115], color: 0xffffff },
          { shape: "box", size: [0.04, 0.04, 0.004], at: [-0.01, 1.31, 0.121], color: 0x111827 },
          { shape: "box", size: [0.04, 0.04, 0.004], at: [0.07, 1.31, 0.121], color: 0x111827 },
          { shape: "box", size: [0.04, 0.04, 0.004], at: [-0.01, 1.23, 0.121], color: 0x111827 },
          { shape: "box", size: [0.03, 0.03, 0.004], at: [0.06, 1.24, 0.121], color: 0x111827 },
          // The player's phone held up to scan it: the preview shows the link.
          { shape: "box", size: [0.09, 0.17, 0.012], at: [-0.28, 1.5, 0.34], color: 0x111827 },
          { shape: "box", size: [0.078, 0.15, 0.004], at: [-0.28, 1.5, 0.348], color: 0x38bdf8, emissive: 0x0c4a6e },
        ],
        { x: METER_SPOT.x, z: METER_SPOT.z, rotY: Math.PI },
      ),
    );

    // Skimmer over the card slot, a thick keypad overlay, a pinhole camera strip.
    this.addStaging(
      "atm-skimmer",
      batch(
        [
          { shape: "box", size: [0.38, 0.12, 0.2], at: [0, 1.2, 0.44], color: 0x3f6212 },
          { shape: "box", size: [0.64, 0.07, 0.29], at: [0, 1.09, 0.44], color: 0x475569 },
          { shape: "box", size: [0.5, 0.04, 0.04], at: [0, 1.75, 0.37], color: 0x0f172a },
        ],
        { x: ATM_SPOT.x, z: ATM_SPOT.z },
      ),
    );

    // A man who waits a little too close behind whoever uses the ATM.
    const loiterer = cloneModel(MODEL.npcs[3]);
    if (loiterer) {
      loiterer.position.set(ATM_SPOT.x + 1.1, 0, ATM_SPOT.z + 1.4);
      loiterer.rotation.y = Math.atan2(-1.1, -1.4); // looking at the keypad
      const animator = new CharacterAnimator(loiterer, { walk: 1.3, run: 6 });
      this.animated.push({ update: (dt) => loiterer.visible && animator.update(dt, 0), destroy: () => animator.destroy() });
      this.addStaging("atm-loiterer", loiterer);
    } else {
      this.addStaging("atm-loiterer", addInstanced(PERSON, [{ x: ATM_SPOT.x + 1.1, z: ATM_SPOT.z + 1.4, color: 0x64748b }]));
    }

    // Café Wi-Fi sign by the door.
    const sign = makeLabel("📶 FREE WI-FI", { bg: "rgba(15, 118, 110, 0.95)", height: 0.5 });
    sign.position.set(WIFI_SIGN.x, 2.9, WIFI_SIGN.z + 0.15);
    this.third.scene.add(sign);
  }

  // ── Ambient NPCs ───────────────────────────────────────────
  // Rigged CC0 characters (one skinned clone each, animation skipped
  // while culled), or two instanced placeholder meshes for all of them.
  buildNpcs() {
    const loops = [
      pavementLoop(-95, -40, SOUTH_LANES[0], SOUTH_LANES[1], 2),
      pavementLoop(-60, -5, NORTH_LANES[0], NORTH_LANES[1], 1.5),
      pavementLoop(-20, 40, SOUTH_LANES[1], SOUTH_LANES[0], 0),
      pavementLoop(0, 60, NORTH_LANES[1], NORTH_LANES[0], 2),
      pavementLoop(30, 95, SOUTH_LANES[0], SOUTH_LANES[1], 1),
      pavementLoop(50, 95, NORTH_LANES[0], NORTH_LANES[1], 0),
      pavementLoop(-90, -50, NORTH_LANES[1], NORTH_LANES[0], 3),
      pavementLoop(-40, 10, SOUTH_LANES[1], SOUTH_LANES[0], 0),
    ];
    const count = Math.min(loops.length, this.quality.npcCount ?? loops.length);
    this.npcs = loops.slice(0, count).map((pts, i) => createNpc(pts, { start: i % 4, speed: 1.1 + (i % 3) * 0.2 }));
    this.npcTime = 0;

    this.npcBodies = this.buildNpcModels();
    if (this.npcBodies) return;
    const colors = [0xef4444, 0x8b5cf6, 0x10b981, 0xf59e0b, 0x0ea5e9, 0xec4899, 0x64748b, 0x84cc16];
    this.npcGroup = addInstanced(PERSON, this.npcs.map((n, i) => ({ x: n.x, z: n.z, color: colors[i] })), { merge: false });
    this.npcGroup.children.forEach((m) => (m.frustumCulled = false));
    this.third.scene.add(this.npcGroup);
  }

  /** @returns {{ object, animator }[] | null} null when any model is missing */
  buildNpcModels() {
    const keys = splitByVariant(getManifest(), MODEL.npcs, this.npcs);
    if (!keys.size) return null;
    const order = this.npcs.map((_, i) => MODEL.npcs.filter((k) => keys.has(k))[i % keys.size]);
    const bodies = [];
    for (const key of order) {
      const object = cloneModel(key, { castShadow: this.quality.shadows });
      if (!object) break;
      bodies.push({ object, animator: new CharacterAnimator(object, { walk: 1.3, run: 6 }) });
    }
    if (bodies.length !== this.npcs.length || !bodies.every((b) => b.animator.ok)) {
      bodies.forEach((b) => b.animator.destroy());
      return null;
    }
    for (const b of bodies) this.third.scene.add(b.object);
    this.events.once("shutdown", () => bodies.forEach((b) => b.animator.destroy()));
    return bodies;
  }

  /** Tree canopies, hideable one by one when they block the view of the player. */
  buildCanopies(trees) {
    const group = addInstanced(TREE_CANOPY, trees);
    this.third.scene.add(group);
    const meshes = group.children.filter((m) => m.isInstancedMesh);
    const base = meshes.map((m) =>
      trees.map((_, i) => {
        const matrix = new THREE.Matrix4();
        m.getMatrixAt(i, matrix); // fills matrix, returns nothing
        return matrix;
      }),
    );
    this.canopies = { trees, meshes, base, hidden: new Set(), hide: new THREE.Matrix4().makeScale(0, 0, 0) };
  }

  updateCanopies(player) {
    const c = this.canopies;
    if (!c) return;
    const eye = this.third.camera.position;
    const next = occludingCanopies(c.trees, eye, { x: player.x, y: player.y + 1.5, z: player.z });
    if (next.size === c.hidden.size && [...next].every((i) => c.hidden.has(i))) return;
    c.meshes.forEach((mesh, k) => {
      for (const i of c.hidden) if (!next.has(i)) mesh.setMatrixAt(i, c.base[k][i]);
      for (const i of next) if (!c.hidden.has(i)) mesh.setMatrixAt(i, c.hide);
      mesh.instanceMatrix.needsUpdate = true;
    });
    c.hidden = next;
  }

  updateWorld(dt, player) {
    this.updateCanopies(player);
    if (!this.npcs) return;
    this.npcTime += dt;
    this.npcs = this.npcs.map((npc) => stepNpc(npc, dt));
    if (this.npcBodies) this.placeNpcModels(dt, player);
    else this.placeNpcPlaceholders(player);
  }

  placeNpcModels(dt, player) {
    this.npcs.forEach((npc, i) => {
      const { object, animator } = this.npcBodies[i];
      object.visible = !isCulled(npc, player);
      if (!object.visible) return;
      object.position.set(npc.x, 0, npc.z);
      object.rotation.y = npc.heading;
      animator.update(dt, npc.moving ? npc.speed : 0);
    });
  }

  placeNpcPlaceholders(player) {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const [bodies, heads] = this.npcGroup.children;
    this.npcs.forEach((npc, i) => {
      const hidden = isCulled(npc, player);
      const bob = npc.moving ? Math.abs(Math.sin(this.npcTime * 8 + i)) * 0.06 : 0;
      q.setFromAxisAngle(up, npc.heading);
      s.setScalar(hidden ? 0 : 1);
      p.set(npc.x, 0.75 + bob, npc.z);
      bodies.setMatrixAt(i, m.compose(p, q, s));
      p.set(npc.x, 1.5 + bob, npc.z);
      heads.setMatrixAt(i, m.compose(p, q, s));
    });
    bodies.instanceMatrix.needsUpdate = true;
    heads.instanceMatrix.needsUpdate = true;
  }

  buildBounds() {
    const { x: half, z: zEdge } = BOUNDS;
    this.addCollider(-half, 5, 0, 1, 10, zEdge * 2);
    this.addCollider(half, 5, 0, 1, 10, zEdge * 2);
    this.addCollider(0, 5, -zEdge, half * 2, 10, 1);
    this.addCollider(0, 5, zEdge, half * 2, 10, 1);
  }
}
