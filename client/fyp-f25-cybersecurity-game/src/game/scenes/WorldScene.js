// ============================================================
// WorldScene.js — base class for every walkable 3D scene (the
// street and the 6 interiors). Subclasses implement buildWorld()
// and set this.location; this class owns everything shared:
//
//  - Enable3D setup, quality presets, sky / fog / lights
//  - player, input, third-person camera, position writes
//  - doors: pads that switch scene with a fade, or say "locked"
//  - interactions: nearest object shows a prompt, E uses it
//  - phone (P) and pause, which both freeze input
//  - teardown, including what Enable3D leaves behind on a scene
//    switch (its renderer, resize listener and GPU resources)
// ============================================================

import * as THREE from "three";
import { pulse01 } from "../systems/motion";
import { Scene3D } from "@enable3d/phaser-extension";
import EventBus from "../engine/EventBus";
import { EVENTS } from "../engine/events";
import { resolveQuality, readDeviceCaps } from "../engine/quality";
import { registerRenderer } from "../engine/rendererRegistry";
import PlayerController from "../player/PlayerController";
import ThirdPersonCamera from "../player/ThirdPersonCamera";
import InputController from "../player/InputController";
import {
  getSettings,
  subscribeSettings,
  isInputActive,
  getSessionStatus,
  setSessionStatus,
  setPlayerLocation,
  createPositionWriter,
  getTransition,
  setTransition,
  setPrompt,
  showToast,
  setPhoneOpen,
  isArmedTarget,
  subscribeArmed,
  getArmed,
} from "../store/bridge";
import InvestigationMode from "./InvestigationMode";
import { launchMiniGame, stopMiniGames } from "../minigames/registry";
import { SESSION_STATUS } from "../store/sessionStore";
import { InteractionRegistry, promptText } from "../systems/interaction";
import {
  PHASE,
  FADE_MS,
  startTransition,
  sceneSwitched,
  transitionDone,
  onPad,
} from "../systems/transitions";
import { captureEnable3dSetup, releaseEnable3d } from "../engine/enable3dCleanup";
import { preloadModels } from "../assets/ModelLibrary";
import { STATS_ENABLED } from "../engine/device";
import { modelsForScene } from "../assets/sceneModels";
import { setMaterialQuality, pbrEnabled, material as makeMaterial } from "../render/materials";
import { setMaxAnisotropy, preloadTextures } from "../render/textures";
import { lightingFor, setupRenderer, applySkyEnvironment, applyRoomEnvironment, SUN_DIRECTION } from "../render/environment";
import BlobShadows from "../render/blobShadows";
import { setWorldUVs } from "./kit/props";

export const STATIC = { mass: 0, collisionFlags: 1 };
const FALL_LIMIT = -20;

let ring = null;
/** White ring on transparent: tinted per door by the material colour. Drawn once. */
function ringTexture() {
  if (ring) return ring;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  const fill = g.createRadialGradient(64, 64, 10, 64, 64, 58);
  fill.addColorStop(0, "rgba(255,255,255,0.05)");
  fill.addColorStop(0.75, "rgba(255,255,255,0.22)");
  fill.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = fill;
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = "rgba(255,255,255,0.95)";
  g.lineWidth = 5;
  g.beginPath();
  g.arc(64, 64, 50, 0, Math.PI * 2);
  g.stroke();
  g.lineWidth = 2;
  g.strokeStyle = "rgba(255,255,255,0.5)";
  g.beginPath();
  g.arc(64, 64, 41, 0, Math.PI * 2);
  g.stroke();
  ring = new THREE.CanvasTexture(c);
  ring.colorSpace = THREE.SRGBColorSpace;
  return ring;
}

export default class WorldScene extends Scene3D {
  /**
   * Subclasses set in their constructor or buildWorld():
   *   this.location = { id, name }        HUD name, store location
   *   this.sky, this.fogNear              look
   *   this.defaultSpawn = {x,y,z,yaw}     where the player starts
   */
  constructor(key) {
    super({ key });
    this.sky = 0xbfe3ff;
    this.fogNear = 30;
    this.indoor = false;
    this.blobCount = 4; // contact shadows when shadow maps are off (player + scene extras)
  }

  init(data = {}) {
    this.spawnData = data.spawn ?? null;
    this.tornDown = false;
    this.leaving = false;
    this.quality = resolveQuality(getSettings().quality, readDeviceCaps());

    // Registered before accessThirdDimension(): Enable3D's own shutdown
    // handler deletes this.third, and ours must run first to dispose it.
    this.events.once("shutdown", () => this.teardown());
    this.events.once("destroy", () => this.teardown());

    // Record what Enable3D adds, so teardown can undo it (enable3dCleanup.js).
    this.enable3d = captureEnable3dSetup(this, (config) =>
      this.accessThirdDimension({ ...config, antialias: this.quality.antialias }),
    );
    registerRenderer(this.game, this.third.renderer);
  }

  create() {
    const { renderer, scene } = this.third;
    setMaterialQuality(this.quality);
    setMaxAnisotropy(renderer.capabilities.getMaxAnisotropy());
    this.light = lightingFor(this.indoor, pbrEnabled());
    setupRenderer(renderer, this.light.exposure);
    scene.background = new THREE.Color(this.sky);
    this.disposeEnvironment = this.indoor
      ? pbrEnabled() ? applyRoomEnvironment(renderer, scene) : () => {}
      : applySkyEnvironment(renderer, scene, { pbr: pbrEnabled() });
    const fog = this.indoor ? this.sky : this.light.fog;
    scene.fog = new THREE.Fog(fog, this.fogNear, this.quality.drawDistance);
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.doors = [];
    this.animated = []; // { update(dt) } objects stepped every frame (staff idles)
    this.staging = new Map(); // name → { object, interactIds } (see addStaging)
    this.padInside = null; // id of the pad the player is standing on
    this.interactions = new InteractionRegistry((item) =>
      setPrompt(item ? { id: item.id, text: promptText(item) } : null),
    );

    this.buildLights();
    this.blobs = this.quality.shadows ? null : new BlobShadows(scene, this.blobCount);
    this.blobs?.claim(); // index 0: the player
    this.buildWorld();
    this.refreshStaging(getArmed());

    const cam = this.third.camera;
    cam.fov = 60;
    cam.near = 0.1;
    this.applyQuality(this.quality);

    const spawn = this.spawnData ?? this.defaultSpawn;
    this.player = new PlayerController(this, spawn);
    this.input3d = new InputController(this.game.canvas);
    this.followCam = new ThirdPersonCamera(this, cam, this.player.object, {
      yaw: spawn.yaw ?? 0,
      distance: this.indoor ? 4.2 : 6,
    });
    this.writePosition = createPositionWriter(5);
    setPlayerLocation(this.location.id);
    EventBus.emit(EVENTS.LOCATION_CHANGED, { ...this.location, sceneKey: this.scene.key });

    this.onCanvasClick = () => {
      if (getSessionStatus() === SESSION_STATUS.READY || getSessionStatus() === SESSION_STATUS.PAUSED) {
        this.input3d.requestLock();
      }
    };
    this.game.canvas.addEventListener("click", this.onCanvasClick);

    this.cleanups = [
      EventBus.on(EVENTS.PAUSE, () => {
        if (getSessionStatus() === SESSION_STATUS.PLAYING) setSessionStatus(SESSION_STATUS.PAUSED);
      }),
      EventBus.on(EVENTS.POINTER_LOCK_CHANGE, (locked) => {
        if (locked) setSessionStatus(SESSION_STATUS.PLAYING);
      }),
      EventBus.on(EVENTS.PHONE_TOGGLE, () => this.togglePhone()),
      EventBus.on(EVENTS.INTERACT_REQUEST, () => this.input3d.queueInteract()),
      // An encounter's defence UI freezes the player like the phone does.
      EventBus.on(EVENTS.ENCOUNTER_UI_OPENED, () => this.input3d.releaseLock()),
      EventBus.on(EVENTS.ENCOUNTER_UI_CLOSED, () => this.input3d.requestLock()),
      EventBus.on(EVENTS.INVESTIGATE_START, (spec) => {
        this.investigation?.destroy();
        this.investigation = new InvestigationMode(this, spec);
      }),
      EventBus.on(EVENTS.INVESTIGATE_END, () => {
        this.investigation?.destroy();
        this.investigation = null;
      }),
      // Intro camera shots (only CityScene defines introShots()).
      EventBus.on(EVENTS.INTRO_SHOT, ({ index }) => {
        const shot = this.introShots?.()[index];
        if (shot) this.followCam.focus(new THREE.Vector3(...shot.position), new THREE.Vector3(...shot.lookAt), { rate: index === 0 ? 8 : 0.9 });
      }),
      EventBus.on(EVENTS.INTRO_END, () => this.followCam.release()),
      EventBus.on(EVENTS.SCREEN_FOCUS, ({ target }) => this.focusScreen(target)),
      EventBus.on(EVENTS.SCREEN_FOCUS_END, () => this.endScreenFocus()),
      EventBus.on(EVENTS.MINIGAME_LAUNCH, ({ gameId, params }) => launchMiniGame(this, gameId, params)),
      EventBus.on(EVENTS.MINIGAME_ABORT, () => stopMiniGames(this)),
      // Ending cutscene: the camera slowly circles the player under the captions.
      EventBus.on(EVENTS.GAME_ENDING, () => (this.endingOrbit = true)),
      EventBus.on(EVENTS.ENDING_CLOSE, () => (this.endingOrbit = false)),
      subscribeArmed((armed) => this.refreshStaging(armed)),
      subscribeSettings((s, prev) => {
        if (s.quality !== prev.quality) this.applyQuality(resolveQuality(s.quality, readDeviceCaps()));
      }),
    ];

    this.statsTimer = 0;

    // First scene of the session: show "click to play". After a door
    // transition the session is already playing (pointer stays locked).
    if (getSessionStatus() === SESSION_STATUS.LOADING) {
      setSessionStatus(SESSION_STATUS.READY);
      EventBus.emit(EVENTS.GAME_READY);
    }

    this.finishIncomingTransition();
  }

  /** Override: add meshes, colliders, doors and interactables. */
  buildWorld() {}

  /** Override for per-frame world logic (NPCs etc.). */
  updateWorld() {}

  // ── Lights / quality ───────────────────────────────────────
  buildLights() {
    const scene = this.third.scene;
    const L = this.light;
    this.hemi = new THREE.HemisphereLight(L.sky, L.ground, L.hemi);
    scene.add(this.hemi);
    const sun = new THREE.DirectionalLight(L.sunColor, L.sun);
    const area = this.indoor ? 20 : 120;
    const [dx, dy, dz] = SUN_DIRECTION;
    sun.position.set(dx * 100, dy * 100, dz * 100);
    if (this.indoor) sun.position.set(-6, 14, 8);
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.normalBias = 0.03;
    const s = sun.shadow.camera;
    s.left = -area;
    s.right = area;
    s.top = this.indoor ? area : 60;
    s.bottom = this.indoor ? -area : -60;
    s.near = 1;
    s.far = 250;
    sun.shadow.bias = -0.0005;
    scene.add(sun, sun.target);
    this.sun = sun;
  }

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
    scene.traverse((o) => {
      if (o.material) o.material.needsUpdate = true;
    });
    EventBus.emit(EVENTS.QUALITY_CHANGED, q);
  }

  // ── Static geometry helpers ────────────────────────────────
  /** Invisible static collider box (centre + size). */
  addCollider(x, y, z, width, height, depth) {
    return this.third.physics.add.box(
      { x, y, z, width, height, depth, ...STATIC },
      { lambert: { visible: false } },
    );
  }

  /**
   * Visible static box with a collider (walls, floors).
   * look: a render/materials.js spec, or a colour number.
   */
  addSolid(x, y, z, width, height, depth, look, { shadow = true } = {}) {
    const b = this.third.physics.add.box(
      { x, y, z, width, height, depth, ...STATIC },
      { lambert: { color: 0xffffff } },
    );
    b.material.dispose();
    b.material = makeMaterial(typeof look === "number" ? { color: look } : look);
    // UVs in world metres, so the texture tiles at its real size.
    b.geometry.translate(x, y, z);
    setWorldUVs(b.geometry);
    b.geometry.translate(-x, -y, -z);
    b.receiveShadow = true;
    b.castShadow = shadow;
    return b;
  }

  // ── Doors ──────────────────────────────────────────────────
  /**
   * @param {{ id: string, x: number, z: number, radius?: number,
   *   onEnter: () => void, visible?: boolean }} door
   */
  addDoor(door) {
    const radius = door.radius ?? 1.1;
    if (door.visible !== false) {
      // A soft painted ring (bright rim, faint fill) that breathes slowly.
      const pad = new THREE.Mesh(
        new THREE.PlaneGeometry(radius * 2.2, radius * 2.2),
        new THREE.MeshBasicMaterial({ map: ringTexture(), color: door.color ?? 0x38bdf8, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false }),
      );
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(door.x, 0.045, door.z);
      pad.renderOrder = 2;
      this.third.scene.add(pad);
      door.mesh = pad;
    }
    this.doors.push({ ...door, radius });
    return door;
  }

  checkDoors() {
    const t = this.time.now / 1000;
    for (const d of this.doors) if (d.mesh) d.mesh.material.opacity = 0.55 + 0.4 * pulse01(t, 2.4); // 0.38 Hz
    const p = this.player.position;
    const hit = this.doors.find((d) => onPad(p, d, d.radius));
    const id = hit?.id ?? null;
    // Edge-triggered: only when stepping onto a pad, not while on it.
    if (id && id !== this.padInside) hit.onEnter();
    this.padInside = id;
  }

  /**
   * Fade out, then start another scene with spawn data. The next
   * scene's models load during the fade (they are usually cached).
   */
  goTo(sceneKey, data = {}) {
    if (this.leaving) return false;
    const res = startTransition(getTransition(), { from: this.scene.key, to: sceneKey });
    if (!res.ok) return false;
    this.leaving = true;
    setTransition(res.state);
    setPrompt(null);
    const faded = new Promise((resolve) => this.time.delayedCall(FADE_MS, resolve));
    Promise.all([faded, preloadModels(modelsForScene(sceneKey)), preloadTextures()]).then(() => {
      if (!this.tornDown) this.scene.start(sceneKey, data);
    });
    return true;
  }

  finishIncomingTransition() {
    const t = getTransition();
    if (t.phase !== PHASE.FADING_OUT) return;
    setTransition(sceneSwitched(t));
    // One frame for the first render, then fade in.
    this.time.delayedCall(50, () => {
      setTransition(transitionDone(getTransition()));
    });
  }

  lockedDoor(message) {
    showToast(message);
  }

  // ── Staging props ──────────────────────────────────────────
  /**
   * A prop that only exists while an armed encounter lists it in
   * staging.show (a USB stick on the pavement, a QR sticker, a pop-up
   * over the laptop). Interactables tied to it are disabled when hidden.
   */
  addStaging(name, object, { interactIds = [] } = {}) {
    object.visible = false;
    this.third.scene.add(object);
    this.staging.set(name, { object, interactIds });
    for (const id of interactIds) this.interactions.setEnabled(id, false);
    return object;
  }

  refreshStaging(armed) {
    if (!this.staging) return;
    const shown = new Set(armed?.staging?.show ?? []);
    for (const [name, { object, interactIds }] of this.staging) {
      const on = shown.has(name);
      object.visible = on;
      for (const id of interactIds) this.interactions?.setEnabled(id, on);
    }
  }

  // ── Interactions ───────────────────────────────────────────
  /**
   * @param {{ id, label, verb?, kind?, x, y?, z, radius?, data? }} item
   */
  addInteractable({ x, y = 1, z, ...item }) {
    return this.interactions.register({ ...item, position: { x, y, z } });
  }

  useInteractable(item) {
    EventBus.emit(EVENTS.INTERACT, {
      id: item.id,
      kind: item.kind ?? "inspect",
      label: item.label,
      data: item.data ?? null,
      sceneKey: this.scene.key,
    });
    // An armed encounter on this object starts instead (ScenarioRunner
    // listens to INTERACT); otherwise show the object's description.
    if (item.data?.description && !isArmedTarget(item.id)) showToast(item.data.description);
  }

  /**
   * Frame a terminal or PC while its screen is open (GAME_PLAN §7):
   * the camera moves in front of the object, on the player's side.
   */
  focusScreen(targetId) {
    const item = this.interactions.items.get(targetId);
    if (!item) return;
    const p = item.position;
    const target = new THREE.Vector3(p.x, 1.15, p.z);
    const from = this.player.object.position.clone().setY(0);
    const dir = from.sub(new THREE.Vector3(p.x, 0, p.z));
    if (dir.lengthSq() < 1e-4) dir.set(0, 0, 1);
    dir.normalize();
    const eye = target.clone().addScaledVector(dir, 1.6).setY(1.75);
    this.screenFocus = { playerWasVisible: this.player.object.visible };
    this.player.object.visible = false; // it would stand in front of the screen
    this.followCam.focus(eye, target, { rate: 5 });
  }

  endScreenFocus() {
    if (!this.screenFocus) return;
    this.player.object.visible = this.screenFocus.playerWasVisible;
    this.screenFocus = null;
    this.followCam.release();
  }

  // ── Phone ──────────────────────────────────────────────────
  togglePhone() {
    const status = getSessionStatus();
    if (status === SESSION_STATUS.PLAYING) {
      setSessionStatus(SESSION_STATUS.PHONE); // before releasing the lock: not a pause
      setPhoneOpen(true);
      this.input3d.releaseLock();
      EventBus.emit(EVENTS.PHONE_OPENED);
    } else if (status === SESSION_STATUS.PHONE) {
      setPhoneOpen(false);
      // Paused until the pointer is locked again (needs a user gesture;
      // P key and the close button both are one).
      setSessionStatus(SESSION_STATUS.PAUSED);
      this.input3d.requestLock();
      EventBus.emit(EVENTS.PHONE_CLOSED);
    }
  }

  // ── Loop ───────────────────────────────────────────────────
  update(_time, deltaMs) {
    if (!this.player) return;
    const dt = Math.min(deltaMs / 1000, 0.1);
    const active = isInputActive() && !this.leaving;

    const look = this.input3d.consumeLook();
    if (active) {
      const s = getSettings();
      this.followCam.look(look.dx, look.dy, s.mouseSensitivity, s.invertY);
    }

    this.player.update(
      dt,
      { keys: this.input3d.keys, stick: this.input3d.stick, jump: this.input3d.consumeJump(), active },
      this.followCam.yaw,
    );
    if (this.endingOrbit) this.followCam.yaw += dt * 0.15;
    this.followCam.update(dt);

    const p = this.player.position;
    if (p.y < FALL_LIMIT) this.player.teleport(this.defaultSpawn);
    this.writePosition(p);

    if (this.blobs) {
      const r = 0.9 * Math.max(0.4, 1 - Math.max(0, p.y - 0.85) / 3); // smaller while jumping
      this.blobs.set(0, p.x, p.z, r);
    }
    this.updateWorld(dt, p);
    for (const a of this.animated) a.update(dt);
    this.investigation?.update(dt);

    if (!this.leaving) {
      this.checkDoors();
      const current = this.interactions.update(p, this.player.facing);
      if (this.input3d.consumeInteract() && current && active) this.useInteractable(current);
    }

    if (STATS_ENABLED) this.reportStats(deltaMs);
  }

  reportStats(deltaMs) {
    this.statsTimer += deltaMs;
    if (this.statsTimer < 500) return;
    this.statsTimer = 0;
    const info = this.third.renderer.info.render;
    EventBus.emit(EVENTS.STATS, {
      fps: Math.round(this.game.loop.actualFps),
      drawCalls: info.calls,
      triangles: info.triangles,
      scene: this.scene.key,
      quality: this.quality.id,
    });
  }

  teardown() {
    if (this.tornDown) return;
    this.tornDown = true;
    this.cleanups?.forEach((u) => u());
    this.disposeEnvironment?.();
    this.disposeEnvironment = null;
    this.investigation?.destroy();
    this.investigation = null;
    this.game.canvas?.removeEventListener("click", this.onCanvasClick);
    this.interactions?.clear();
    // Switching scene through a door keeps the pointer locked.
    this.input3d?.destroy({ keepLock: this.leaving });
    this.followCam?.destroy();
    this.player?.destroy();
    setPrompt(null);

    releaseEnable3d(this, this.enable3d);
    // Drop references so the old world can be garbage collected.
    this.animated?.forEach((a) => a.destroy?.());
    this.player = this.followCam = this.input3d = this.interactions = null;
    this.doors = [];
    this.animated = [];
    this.staging?.clear();
  }
}
