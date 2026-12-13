// ============================================================
// CityScene.js — the Phase 1 street blockout as an Enable3D
// Scene3D: ground, road, pavements, 7 placeholder buildings with
// door markers and name labels, street lamps, lighting, sky, fog,
// and the third-person player. Phase 2 dresses it with CC0 models.
// ============================================================

import * as THREE from "three";
import { Scene3D } from "@enable3d/phaser-extension";
import EventBus from "../engine/EventBus";
import { EVENTS } from "../engine/events";
import { resolveQuality, readDeviceCaps } from "../engine/quality";
import { registerRenderer } from "../engine/rendererRegistry";
import {
  STREET,
  LOCATIONS,
  PAVEMENT_EDGE,
  SPAWN,
  LAMP_XS,
  buildingCenter,
  doorPosition,
} from "./cityLayout";
import PlayerController from "../player/PlayerController";
import ThirdPersonCamera from "../player/ThirdPersonCamera";
import InputController from "../player/InputController";
import {
  getSettings,
  subscribeSettings,
  isInputActive,
  setSessionStatus,
  setPlayerLocation,
  createPositionWriter,
} from "../store/bridge";
import { SESSION_STATUS } from "../store/sessionStore";

const SKY = 0xbfe3ff;
const STATIC = { mass: 0, collisionFlags: 1 };
const FALL_LIMIT = -20;

export default class CityScene extends Scene3D {
  constructor() {
    super({ key: "CityScene" });
  }

  init() {
    this.quality = resolveQuality(getSettings().quality, readDeviceCaps());
    this.accessThirdDimension({ antialias: this.quality.antialias });
    registerRenderer(this.game, this.third.renderer);
  }

  create() {
    const { renderer } = this.third;
    this.third.scene.background = new THREE.Color(SKY);
    this.third.scene.fog = new THREE.Fog(SKY, 30, this.quality.drawDistance);
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.buildLights();
    this.buildGround();
    this.buildBuildings();
    this.buildLamps();
    this.buildBounds();

    // Camera
    const cam = this.third.camera;
    cam.fov = 60;
    cam.near = 0.1;
    this.applyQuality(this.quality);

    // Player + controls
    this.player = new PlayerController(this, SPAWN);
    this.input3d = new InputController(this.game.canvas);
    this.followCam = new ThirdPersonCamera(this, cam, this.player.object, { yaw: SPAWN.yaw });
    this.writePosition = createPositionWriter(5);
    setPlayerLocation("street");

    // Clicking the game while not playing grabs the pointer.
    this.onCanvasClick = () => {
      if (!isInputActive()) this.input3d.requestLock();
    };
    this.game.canvas.addEventListener("click", this.onCanvasClick);

    this.cleanups = [
      EventBus.on(EVENTS.PAUSE, () => setSessionStatus(SESSION_STATUS.PAUSED)),
      EventBus.on(EVENTS.POINTER_LOCK_CHANGE, (locked) => {
        if (locked) setSessionStatus(SESSION_STATUS.PLAYING);
      }),
      subscribeSettings((s, prev) => {
        if (s.quality !== prev.quality) {
          this.applyQuality(resolveQuality(s.quality, readDeviceCaps()));
        }
      }),
    ];

    this.statsTimer = 0;
    this.events.once("shutdown", () => this.teardown());
    this.events.once("destroy", () => this.teardown());

    setSessionStatus(SESSION_STATUS.READY);
    EventBus.emit(EVENTS.GAME_READY);
  }

  // ── Quality ────────────────────────────────────────────────
  applyQuality(q) {
    this.quality = q;
    const { renderer, camera, scene } = this.third;
    renderer.setPixelRatio(q.pixelRatio);
    renderer.setSize(this.scale.baseSize.width, this.scale.baseSize.height, false);
    renderer.shadowMap.enabled = q.shadows;
    if (this.sun) this.sun.castShadow = q.shadows;
    camera.far = q.drawDistance + 20;
    camera.updateProjectionMatrix();
    if (scene.fog) scene.fog.far = q.drawDistance;
    // Materials must recompile when shadows toggle.
    scene.traverse((o) => {
      if (o.material) o.material.needsUpdate = true;
    });
    EventBus.emit(EVENTS.QUALITY_CHANGED, q);
  }

  // ── World building ─────────────────────────────────────────
  buildLights() {
    const scene = this.third.scene;
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8d7c6a, 1.6));

    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(-40, 80, 30);
    sun.shadow.mapSize.set(2048, 2048);
    const s = sun.shadow.camera;
    s.left = -120;
    s.right = 120;
    s.top = 60;
    s.bottom = -60;
    s.near = 1;
    s.far = 250;
    sun.shadow.bias = -0.0005;
    scene.add(sun);
    scene.add(sun.target);
    this.sun = sun;
  }

  buildGround() {
    const { physics } = this.third;
    const g = STREET.groundSize;

    // Grass: one big physics box, top surface at y = 0.
    const grass = physics.add.box(
      { x: 0, y: -0.5, z: 0, width: g, height: 1, depth: g, ...STATIC },
      { lambert: { color: 0x9ccf7a } },
    );
    grass.receiveShadow = true;

    // Road and pavements are visual only (thin planes just above the grass).
    const flat = (w, d, color, z, y) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, d),
        new THREE.MeshLambertMaterial({ color }),
      );
      m.rotation.x = -Math.PI / 2;
      m.position.set(0, y, z);
      m.receiveShadow = true;
      this.third.scene.add(m);
      return m;
    };
    flat(STREET.length + 40, STREET.roadWidth, 0x4b5563, 0, 0.01);
    const pz = STREET.roadWidth / 2 + STREET.pavementWidth / 2;
    flat(STREET.length + 40, STREET.pavementWidth, 0xd1d5db, -pz, 0.02);
    flat(STREET.length + 40, STREET.pavementWidth, 0xd1d5db, pz, 0.02);

    // Dashed centre line, one instanced mesh.
    const dashes = Math.floor((STREET.length + 40) / 6);
    const line = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(3, 0.25),
      new THREE.MeshBasicMaterial({ color: 0xf8fafc }),
      dashes,
    );
    const m = new THREE.Matrix4();
    const rot = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
    for (let i = 0; i < dashes; i++) {
      m.makeTranslation(-(STREET.length + 40) / 2 + i * 6 + 1.5, 0.03, 0).multiply(rot);
      line.setMatrixAt(i, m);
    }
    this.third.scene.add(line);
  }

  buildBuildings() {
    const { physics } = this.third;
    this.doors = [];
    for (const loc of LOCATIONS) {
      const c = buildingCenter(loc);
      const box = physics.add.box(
        { x: c.x, y: c.y, z: c.z, width: loc.width, height: loc.height, depth: loc.depth, ...STATIC },
        { lambert: { color: loc.color } },
      );
      box.castShadow = true;
      box.receiveShadow = true;
      box.name = `building:${loc.id}`;

      // Door marker: a dark slab on the front wall plus a glowing
      // floor pad the player will walk into in Phase 2.
      const d = doorPosition(loc);
      const door = new THREE.Mesh(
        new THREE.BoxGeometry(2.2, 2.5, 0.2),
        new THREE.MeshLambertMaterial({ color: 0x3f2a1d }),
      );
      door.position.set(d.x, d.y, d.z - loc.side * 0.05);
      this.third.scene.add(door);

      const pad = new THREE.Mesh(
        new THREE.CircleGeometry(1.1, 24),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.55 }),
      );
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(d.x, 0.04, d.z - loc.side * 1.6);
      pad.name = `door:${loc.id}`;
      this.third.scene.add(pad);
      this.doors.push({ id: loc.id, position: pad.position.clone() });

      const label = this.makeLabel(loc.name);
      label.position.set(d.x, 3.6, d.z - loc.side * 0.4);
      this.third.scene.add(label);
    }
  }

  makeLabel(text) {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    const font = "600 44px system-ui, sans-serif";
    ctx.font = font;
    const w = Math.ceil(ctx.measureText(text).width) + 48;
    canvas.width = w;
    canvas.height = 72;
    ctx.font = font;
    ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
    ctx.beginPath();
    ctx.roundRect(0, 0, w, 72, 16);
    ctx.fill();
    ctx.fillStyle = "#f8fafc";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 24, 38);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false }));
    const h = 0.9;
    sprite.scale.set((w / 72) * h, h, 1);
    return sprite;
  }

  buildLamps() {
    // Poles and heads as two instanced meshes (2 draw calls total).
    const count = LAMP_XS.length * 2;
    const poles = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.09, 0.12, 5, 8),
      new THREE.MeshLambertMaterial({ color: 0x374151 }),
      count,
    );
    const heads = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.5, 0.25, 0.9),
      new THREE.MeshLambertMaterial({ color: 0xfef3c7, emissive: 0x7c6a2a }),
      count,
    );
    const m = new THREE.Matrix4();
    let i = 0;
    for (const x of LAMP_XS) {
      for (const side of [-1, 1]) {
        const z = side * (STREET.roadWidth / 2 + 0.6);
        m.makeTranslation(x, 2.5, z);
        poles.setMatrixAt(i, m);
        m.makeTranslation(x, 5, z - side * 0.4);
        heads.setMatrixAt(i, m);
        // Thin static collider so the player bumps into the pole.
        this.third.physics.add.box(
          { x, y: 2.5, z, width: 0.25, height: 5, depth: 0.25, ...STATIC },
          { lambert: { visible: false } },
        );
        i++;
      }
    }
    poles.castShadow = true;
    this.third.scene.add(poles, heads);
  }

  buildBounds() {
    // Invisible walls so the player cannot leave the street area.
    const { physics } = this.third;
    const half = STREET.length / 2 + 20;
    const zEdge = PAVEMENT_EDGE + 40;
    const wall = (x, z, w, d) =>
      physics.add.box({ x, y: 5, z, width: w, height: 10, depth: d, ...STATIC }, { lambert: { visible: false } });
    wall(-half, 0, 1, zEdge * 2);
    wall(half, 0, 1, zEdge * 2);
    wall(0, -zEdge, half * 2, 1);
    wall(0, zEdge, half * 2, 1);
  }

  // ── Loop ───────────────────────────────────────────────────
  update(_time, deltaMs) {
    if (!this.player) return;
    const dt = Math.min(deltaMs / 1000, 0.1);
    const active = isInputActive();
    const settings = getSettings();

    if (active) {
      const { dx, dy } = this.input3d.consumeLook();
      this.followCam.look(dx, dy, settings.mouseSensitivity, settings.invertY);
    }
    this.player.update(
      dt,
      { keys: this.input3d.keys, jump: active && this.input3d.consumeJump(), active },
      this.followCam.yaw,
    );
    this.followCam.update(dt);

    const p = this.player.position;
    if (p.y < FALL_LIMIT) this.player.teleport(SPAWN);
    this.writePosition(p);

    if (import.meta.env.DEV) {
      this.statsTimer += deltaMs;
      if (this.statsTimer >= 500) {
        this.statsTimer = 0;
        const info = this.third.renderer.info.render;
        EventBus.emit(EVENTS.STATS, {
          fps: Math.round(this.game.loop.actualFps),
          drawCalls: info.calls,
          triangles: info.triangles,
        });
      }
    }
  }

  teardown() {
    if (this.tornDown) return;
    this.tornDown = true;
    this.cleanups?.forEach((u) => u());
    this.game.canvas?.removeEventListener("click", this.onCanvasClick);
    this.input3d?.destroy();
    this.followCam?.destroy();
    this.player?.destroy();
  }
}
