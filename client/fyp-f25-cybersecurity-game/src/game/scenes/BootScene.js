// ============================================================
// BootScene.js — loads ammo.js physics and the street's models
// with a progress bar, then starts the city. Models that fail to
// load fall back to placeholders, so they never block the game. The bar is drawn in Phaser so it shows
// even before React overlays know the game exists.
// ============================================================

import * as Phaser from "phaser";
import EventBus from "../engine/EventBus";
import { EVENTS } from "../engine/events";
import { loadAmmo } from "../engine/ammo";
import { setLoadProgress, failSession } from "../store/bridge";
import { preloadModels } from "../assets/ModelLibrary";
import { modelsForScene } from "../assets/sceneModels";
import { preloadTextures } from "../render/textures";
import { setMaterialQuality } from "../render/materials";
import { resolveQuality, readDeviceCaps } from "../engine/quality";
import { getSettings } from "../store/bridge";

export default class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: "BootScene" });
  }

  create() {
    const { width, height } = this.scale;
    this.cameras.main.setBackgroundColor("#0b1220");
    const barW = Math.min(360, width * 0.7);
    const x = (width - barW) / 2;
    const y = height / 2;

    this.add
      .text(width / 2, y - 40, "CyberCity", { fontFamily: "system-ui, sans-serif", fontSize: "28px", color: "#e2e8f0" })
      .setOrigin(0.5);
    const label = this.add
      .text(width / 2, y + 28, "Loading physics…", { fontFamily: "system-ui, sans-serif", fontSize: "14px", color: "#94a3b8" })
      .setOrigin(0.5);
    this.add.rectangle(x, y, barW, 8, 0x1e293b).setOrigin(0, 0.5);
    const bar = this.add.rectangle(x, y, 1, 8, 0x38bdf8).setOrigin(0, 0.5);

    // ammo.wasm loads as one script + one wasm fetch, so there is no
    // byte progress to read. Ease towards 90 % while waiting.
    let progress = 0;
    const report = (p) => {
      progress = p;
      bar.width = Math.max(1, barW * p);
      setLoadProgress(p);
      EventBus.emit(EVENTS.BOOT_PROGRESS, p);
    };
    const timer = this.time.addEvent({
      delay: 50,
      loop: true,
      callback: () => report(progress + (0.9 - progress) * 0.08),
    });

    loadAmmo()
      .then(() => {
        label.setText("Loading the city…");
        // Models are converted to the quality tier's material type as they load.
        setMaterialQuality(resolveQuality(getSettings().quality, readDeviceCaps()));
        return Promise.all([preloadModels(modelsForScene("CityScene")), preloadTextures()]);
      })
      .then(() => {
        timer.remove();
        report(1);
        label.setText("Building the city…");
        // One frame so the full bar is visible before the heavy create().
        this.time.delayedCall(30, () => this.scene.start("CityScene"));
      })
      .catch((err) => {
        timer.remove();
        label.setText("Could not load the physics engine.").setColor("#f87171");
        failSession(err.message);
        EventBus.emit(EVENTS.GAME_ERROR, { message: err.message });
      });
  }
}
