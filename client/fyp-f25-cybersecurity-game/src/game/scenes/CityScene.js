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
  PAVEMENT_EDGE,
  SPAWN,
  LAMP_XS,
  buildingCenter,
  doorPosition,
} from "./cityLayout";
import { StaticBatch, addInstanced, makeLabel } from "./kit/props";
import {
  TREE,
  BENCH,
  CAR,
  ATM,
  PARKING_METER,
  CAFE_TABLE,
  UMBRELLA,
  BIN,
  PERSON,
  PALETTE,
} from "./kit/prefabs";
import { getUnlocked, subscribeUnlocked, setObjective } from "../store/bridge";
import { resolveDoor } from "../systems/transitions";
import { createNpc, stepNpc, isCulled, pavementLoop } from "../systems/npc";
import { cloneModel, getManifest, instancedModel } from "../assets/ModelLibrary";
import { MODEL, splitByVariant } from "../assets/manifest";
import CharacterAnimator from "../assets/CharacterAnimator";

const NORTH_LANES = [-6.8, -8.8];
const SOUTH_LANES = [6.8, 8.8];
const ATM_SPOT = { x: 21, z: -11.4 };
const METER_SPOT = { x: -31, z: 5.6 };
const USB_SPOT = { x: -38.5, z: -9.4 };

export default class CityScene extends WorldScene {
  constructor() {
    super("CityScene");
    this.location = { id: "street", name: "The Street" };
    this.defaultSpawn = SPAWN;
  }

  buildWorld() {
    this.buildGround();
    this.buildBuildings();
    this.buildLamps();
    this.buildStreetProps();
    this.buildNpcs();
    this.buildBounds();
    setObjective("Explore the street, then head home.");
  }

  // ── Ground ─────────────────────────────────────────────────
  buildGround() {
    const g = STREET.groundSize;
    const grass = this.addSolid(0, -0.5, 0, g, 1, g, 0x9ccf7a, { shadow: false });
    grass.castShadow = false;

    const flat = (w, d, color, z, y) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshLambertMaterial({ color }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(0, y, z);
      m.receiveShadow = true;
      this.third.scene.add(m);
    };
    const len = STREET.length + 40;
    flat(len, STREET.roadWidth, 0x4b5563, 0, 0.01);
    const pz = STREET.roadWidth / 2 + STREET.pavementWidth / 2;
    flat(len, STREET.pavementWidth, 0xd1d5db, -pz, 0.02);
    flat(len, STREET.pavementWidth, 0xd1d5db, pz, 0.02);

    // Dashed centre line + kerbs, one instanced mesh each.
    const dashes = Math.floor(len / 6);
    const line = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(3, 0.25),
      new THREE.MeshBasicMaterial({ color: 0xf8fafc }),
      dashes,
    );
    const m = new THREE.Matrix4();
    const rot = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
    for (let i = 0; i < dashes; i++) {
      m.makeTranslation(-len / 2 + i * 6 + 1.5, 0.03, 0).multiply(rot);
      line.setMatrixAt(i, m);
    }
    this.third.scene.add(line);

    const kerbs = new StaticBatch();
    for (const side of [-1, 1]) {
      kerbs.add([{ shape: "box", size: [len, 0.12, 0.25], at: [0, 0.06, side * STREET.roadWidth / 2], color: 0x9ca3af }]);
    }
    this.third.scene.add(kerbs.build({ castShadow: false }));
  }

  // ── Buildings, doors, lock signs ───────────────────────────
  buildBuildings() {
    const facade = new StaticBatch();
    this.lockSigns = new Map();

    for (const loc of LOCATIONS) {
      const c = buildingCenter(loc);
      const body = this.addSolid(c.x, c.y, c.z, loc.width, loc.height, loc.depth, loc.color);
      body.name = `building:${loc.id}`;
      const front = loc.side * (PAVEMENT_EDGE + 2); // front wall z
      const out = -loc.side; // towards the road

      // Roof trim, window grid, door and awning, merged per colour.
      facade.add([{ shape: "box", size: [loc.width + 0.4, 0.4, loc.depth + 0.4], at: [c.x, loc.height + 0.2, c.z], color: 0x475569 }]);
      const floors = Math.max(1, Math.floor((loc.height - 1) / 3.2));
      const cols = Math.max(2, Math.floor(loc.width / 3.2));
      for (let f = 0; f < floors; f++) {
        for (let i = 0; i < cols; i++) {
          const x = c.x - loc.width / 2 + (i + 0.5) * (loc.width / cols);
          if (f === 0 && Math.abs(x - loc.x) < 2.2) continue; // leave the door free
          facade.add([{ shape: "box", size: [1.4, 1.5, 0.1], at: [x, 1.9 + f * 3.2, front + out * 0.05], color: 0x1e293b, emissive: 0x0b1220 }]);
        }
      }
      const d = doorPosition(loc);
      facade.add([
        { shape: "box", size: [2.2, 2.5, 0.2], at: [d.x, 1.25, front + out * 0.08], color: loc.sceneKey ? 0x3f2a1d : 0x7c2d12 },
        { shape: "box", size: [3.6, 0.15, 1.4], at: [d.x, 2.9, front + out * 0.7], color: 0x0f766e },
      ]);

      const label = makeLabel(loc.name);
      label.position.set(d.x, 3.7, front + out * 0.5);
      this.third.scene.add(label);

      if (loc.sceneKey) {
        const padZ = front + out * 1.6;
        this.addDoor({
          id: `door:${loc.id}`,
          x: d.x,
          z: padZ,
          onEnter: () => this.enterBuilding(loc),
        });
        const lock = makeLabel("🔒 Locked", { bg: "rgba(127, 29, 29, 0.9)", height: 0.6 });
        lock.position.set(d.x, 2.1, front + out * 0.6);
        this.third.scene.add(lock);
        this.lockSigns.set(loc.id, lock);
      }
    }
    this.third.scene.add(facade.build());

    const refreshLocks = (unlocked) => {
      for (const [id, sprite] of this.lockSigns) sprite.visible = !unlocked.includes(id);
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

  // ── Lamps (instanced) ──────────────────────────────────────
  buildLamps() {
    const places = [];
    for (const x of LAMP_XS) {
      for (const side of [-1, 1]) {
        const z = side * (STREET.roadWidth / 2 + 0.6);
        places.push({ x, z, rotY: side > 0 ? Math.PI : 0 });
        this.addCollider(x, 2.5, z, 0.25, 5, 0.25);
      }
    }
    const LAMP = [
      { shape: "cyl", size: [0.09, 0.12, 5], at: [0, 2.5, 0], color: PALETTE.darkMetal },
      { shape: "box", size: [0.5, 0.25, 0.9], at: [0, 5, 0.4], color: 0xfef3c7, emissive: 0x7c6a2a },
    ];
    this.addProps(MODEL.lamp, places, LAMP);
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
    const doorXs = { [-1]: [], [1]: [] };
    for (const loc of LOCATIONS) doorXs[loc.side].push(loc.x);
    const nearDoor = (x, side, gap) => doorXs[side].some((dx) => Math.abs(dx - x) < gap);

    // Trees on the grass strip in front of the buildings and a back row.
    const trees = [];
    for (let x = -95; x <= 95; x += 9) {
      for (const side of [-1, 1]) {
        if (!nearDoor(x, side, 5)) trees.push({ x, z: side * 11, rotY: x * 0.7, scale: 0.85 + ((x * 7) % 3) * 0.08 });
      }
    }
    for (let x = -110; x <= 110; x += 14) {
      trees.push({ x: x + 4, z: -46, rotY: x, scale: 1.2 });
      trees.push({ x, z: 48, rotY: -x, scale: 1.1 });
    }
    this.addProps(MODEL.tree, trees, TREE);
    for (const t of trees) if (Math.abs(t.z) < 20) this.addCollider(t.x, 1, t.z, 0.4, 2, 0.4);

    // Benches facing the road.
    const benches = [-82, -58, -20, 8, 38, 64].map((x, i) => {
      const side = i % 2 === 0 ? 1 : -1;
      return { x, z: side * 9.2, rotY: side > 0 ? Math.PI : 0 };
    });
    this.addProps(MODEL.bench, benches, BENCH);
    for (const b of benches) this.addCollider(b.x, 0.5, b.z, 1.0, 1, 0.5);

    // Parked cars along both kerbs.
    const colors = [0xdc2626, 0x2563eb, 0xf59e0b, 0x10b981, 0xf8fafc, 0x7c3aed, 0x334155];
    const cars = [-88, -55, -28, 2, 30, 58, 88].map((x, i) => ({
      x,
      z: (i % 2 === 0 ? 1 : -1) * 3.7,
      rotY: Math.PI / 2,
      color: colors[i % colors.length],
    }));
    this.addProps(MODEL.cars, cars, CAR);
    for (const c of cars) this.addCollider(c.x, 0.8, c.z, 4.4, 1.6, 2.2);

    // Bins.
    const bins = [-66, -36, 0, 30, 70].map((x, i) => ({ x: x + 3, z: (i % 2 ? -1 : 1) * 9.6 }));
    this.addProps(MODEL.bin, bins, BIN);

    // Cafe terrace in front of the Daily Grind (north side, x = -45).
    const tables = [-51.5, -48.5, -41.5, -38.5].map((x) => ({ x, z: -9.4 }));
    this.addProps(MODEL.cafeTable, tables, CAFE_TABLE);
    this.addProps(MODEL.parasol, tables.map((t, i) => ({ ...t, color: i % 2 ? 0xf97316 : 0x0ea5e9 })), UMBRELLA);
    for (const t of tables) this.addCollider(t.x, 0.4, t.z, 1.6, 0.8, 0.8);

    // One-off props: ATM by SecureBank, parking meter, a USB stick.
    const once = new StaticBatch();
    once.add(ATM, { x: ATM_SPOT.x, z: ATM_SPOT.z, rotY: 0 });
    once.add(PARKING_METER, { x: METER_SPOT.x, z: METER_SPOT.z, rotY: Math.PI });
    once.add([{ shape: "box", size: [0.12, 0.03, 0.05], at: [0, 0.8, 0], color: 0x2563eb }], { x: USB_SPOT.x + 0.2, z: USB_SPOT.z });
    this.third.scene.add(once.build());
    this.addCollider(ATM_SPOT.x, 1, ATM_SPOT.z, 1, 2, 0.7);
    this.addCollider(METER_SPOT.x, 0.7, METER_SPOT.z, 0.3, 1.4, 0.3);

    this.addInteractable({
      id: "street:atm", label: "ATM", x: ATM_SPOT.x, z: ATM_SPOT.z + 0.9, radius: 1.6,
      data: {
        description: "A SecureBank ATM. Check the card slot and keypad before you use any machine.",
        anchor: { x: ATM_SPOT.x, y: 0, z: ATM_SPOT.z, rotY: 0 }, // investigation hotspots are relative to this
      },
    });
    this.addInteractable({
      id: "street:parking-meter", label: "parking meter", x: METER_SPOT.x, z: METER_SPOT.z - 0.7, radius: 1.5,
      data: { description: "A parking meter with a QR code sticker. Who put that sticker there?" },
    });
    this.addInteractable({
      id: "street:usb", label: "USB stick", verb: "Look at", x: USB_SPOT.x, y: 0.8, z: USB_SPOT.z, radius: 1.4,
      data: { description: "Someone left a USB stick on the table. Never plug in a drive you found." },
    });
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
    this.npcGroup = addInstanced(PERSON, this.npcs.map((n, i) => ({ x: n.x, z: n.z, color: colors[i] })));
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

  updateWorld(dt, player) {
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
    const half = STREET.length / 2 + 20;
    const zEdge = PAVEMENT_EDGE + 40;
    this.addCollider(-half, 5, 0, 1, 10, zEdge * 2);
    this.addCollider(half, 5, 0, 1, 10, zEdge * 2);
    this.addCollider(0, 5, -zEdge, half * 2, 10, 1);
    this.addCollider(0, 5, zEdge, half * 2, 10, 1);
  }
}
