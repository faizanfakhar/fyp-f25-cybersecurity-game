// ============================================================
// MiniGameScene.js — base for the 2D mini-games (GAME_PLAN §7, M).
// Runs on top of the 3D world (launched by minigames/registry.js).
// It gives every game the same frame:
//   pick a level (Easy / Normal / Hard) → play against a timer →
//   a clear win / lose card → Continue sends the result summary
//   { gameId, score, durationMs, events } on the EventBus and stops.
// Layout is drawn in a fixed 760×560 design space inside a
// container that is scaled to fit the screen, so it works on
// phones (touch) and desktops (mouse) alike. Subclasses implement
// buildPlay(level), tick(dt) and call finish(won, score, lines).
// A game that defines howTo() gets a how-to-play card the first time
// it is opened (15 s, or until "Got it"); sfx() plays short synthesised
// sounds; key() binds a keyboard key for this run only.
// ============================================================

import * as Phaser from "phaser";
import EventBus from "../engine/EventBus";
import { reportedDuration } from "./resultTiming";
import { EVENTS } from "../engine/events";
import { playSfx } from "./sfx";
import { HOWTO_SEC, hasSeenHowTo, markHowToSeen, howToLabel } from "./howTo";
import { keyCodes, REPEATABLE } from "./keys";
import { offeredLevels } from "./levelPolicy";

export const W = 760;
export const H = 560;
export const FONT = "system-ui, -apple-system, Segoe UI, sans-serif";
const MAX_EVENTS = 250;
const MIN_REPORTED_MS = 6000; // server's minimum plausible duration

export const COLOURS = Object.freeze({
  bg: 0x0f172a,
  panel: 0x1e293b,
  line: 0x334155,
  text: "#e2e8f0",
  muted: "#94a3b8",
  accent: 0x0ea5e9,
  good: 0x10b981,
  bad: 0xef4444,
  warn: 0xf59e0b,
});

export default class MiniGameScene extends Phaser.Scene {
  /** @param {{ gameId: string, params: object }} data */
  init(data) {
    this.gameId = data.gameId;
    this.params = data.params ?? {};
    this.startedAt = performance.now();
    this.trail = []; // { t, type } — never what the player typed
    this.phase = "pick";
    this.timeLeft = 0;
    this.timeTotal = 0;
    this.reported = false;
    this.timerText = null;
  }

  create() {
    // Full-screen shade that also swallows clicks meant for the world.
    this.shade = this.add.rectangle(0, 0, 10, 10, 0x020617, 0.72).setOrigin(0).setInteractive();
    this.root = this.add.container(0, 0);
    const frame = this.add.rectangle(0, 0, W, H, COLOURS.bg).setOrigin(0).setStrokeStyle(2, COLOURS.line);
    this.root.add(frame);
    this.layer = this.add.container(0, 0);
    this.root.add(this.layer);

    this.onResize = () => this.fit();
    this.scale.on("resize", this.onResize);
    this.sys.events.once("shutdown", () => this.teardown());
    this.fit();
    if (this.howTo() && !hasSeenHowTo(this.gameId)) this.showHowTo();
    else this.showPicker();
  }

  // ── How to play (first time) ────────────────────────────────
  /** The card: title, 3–4 illustrated steps and the controls. */
  showHowTo() {
    const info = this.howTo();
    this.clear();
    this.phase = "howto";
    this.howToLeft = HOWTO_SEC;
    this.text(W / 2, 30, `How to play: ${this.title()}`, { size: 26, bold: true, origin: 0.5 });
    info.steps.slice(0, 4).forEach(([icon, line], i) => {
      const y = 100 + i * 78;
      this.layer.add(this.add.rectangle(60, y, W - 120, 64, COLOURS.panel).setOrigin(0).setStrokeStyle(1, COLOURS.line));
      this.text(96, y + 32 - 18, icon, { size: 30, origin: 0.5 });
      this.text(136, y + 10, line, { size: 16, wrap: W - 220 });
    });
    if (info.controls) this.text(W / 2, 420, info.controls, { size: 14, color: COLOURS.muted, origin: 0.5, wrap: 640, align: "center" });
    this.howToButton = this.button(W / 2 - 130, 470, 260, 56, howToLabel(this.howToLeft), () => this.closeHowTo());
  }

  closeHowTo() {
    if (this.phase !== "howto") return;
    markHowToSeen(this.gameId);
    this.sfx("click");
    this.howToButton = null;
    this.showPicker();
  }

  /** Scale the design space to the screen and centre it. */
  fit() {
    const { width, height } = this.scale;
    this.shade.setSize(width, height);
    const s = Math.min(1, (width - 16) / W, (height - 16) / H);
    this.uiScale = s;
    this.root.setScale(s);
    this.root.setPosition(Math.round((width - W * s) / 2), Math.round((height - H * s) / 2));
    this.layoutDom?.();
  }

  /** Design-space point → CSS pixels relative to the viewport. */
  toScreen(x, y) {
    const rect = this.game.canvas.getBoundingClientRect();
    const k = rect.width / this.scale.width;
    return { x: rect.left + (this.root.x + x * this.uiScale) * k, y: rect.top + (this.root.y + y * this.uiScale) * k, k: this.uiScale * k };
  }

  clear() {
    this.layer.removeAll(true);
  }

  // ── Widgets ─────────────────────────────────────────────────
  text(x, y, str, { size = 16, color = COLOURS.text, bold = false, wrap = 0, align = "left", origin = 0 } = {}) {
    const t = this.add.text(x, y, str, {
      fontFamily: FONT,
      fontSize: `${size}px`,
      fontStyle: bold ? "bold" : "normal",
      color,
      align,
      wordWrap: wrap ? { width: wrap } : undefined,
    });
    t.setOrigin(origin, 0);
    this.layer.add(t);
    return t;
  }

  /** A big, touch-friendly button. Returns { box, label, setStyle }. */
  button(x, y, w, h, label, onClick, { fill = COLOURS.accent, color = "#020617", size = 16 } = {}) {
    const box = this.add.rectangle(x, y, w, h, fill).setOrigin(0).setInteractive({ useHandCursor: true });
    const t = this.add.text(x + w / 2, y + h / 2, label, { fontFamily: FONT, fontSize: `${size}px`, fontStyle: "bold", color }).setOrigin(0.5);
    box.on("pointerover", () => box.setAlpha(0.85));
    box.on("pointerout", () => box.setAlpha(1));
    box.on("pointerup", () => onClick());
    this.layer.add([box, t]);
    return {
      box,
      label: t,
      setStyle: (f, c) => {
        box.setFillStyle(f);
        t.setColor(c);
      },
    };
  }

  // ── Flow ────────────────────────────────────────────────────
  showPicker() {
    this.clear();
    this.phase = "pick";
    this.text(W / 2, 40, this.title(), { size: 28, bold: true, origin: 0.5 });
    this.text(W / 2, 90, this.intro(), { size: 16, color: COLOURS.muted, wrap: 620, align: "center", origin: 0.5 });
    const levels = offeredLevels(this.levels(), this.params.level);
    const forced = levels.length === 1 && this.levels().length > 1;
    levels.forEach(([level, name, detail], i) => {
      const y = 230 + i * 86;
      this.button(180, y, 400, 66, "", () => this.start(level), { fill: COLOURS.panel });
      this.text(200, y + 10, name, { size: 20, bold: true });
      this.text(200, y + 38, detail, { size: 14, color: COLOURS.muted });
      this.key(String(i + 1), () => this.phase === "pick" && this.start(level));
    });
    const hint = forced ? "This attack is played at this level (press 1)" : `Choose a level${levels.length ? ` (or press 1–${levels.length})` : ""}`;
    this.text(W / 2, 500, hint, { size: 14, color: COLOURS.muted, origin: 0.5 });
    if (this.howTo()) this.button(W - 64, 16, 44, 44, "?", () => this.phase === "pick" && this.showHowTo(), { fill: COLOURS.panel, color: "#e2e8f0", size: 20 });
  }

  /** Bind a key ("SPACE", "LEFT", "A", "1"…) while this run lasts; one handler per key. */
  key(name, fn) {
    if (typeof window === "undefined") return;
    if (!this.keyBindings) {
      this.keyBindings = new Map(); // KeyboardEvent.code → handler
      this.onKeyDown = (e) => {
        const handler = this.keyBindings?.get(e.code);
        if (!handler || (e.repeat && !REPEATABLE.has(e.code))) return;
        e.preventDefault(); // no page scrolling on arrows / space
        handler();
      };
      window.addEventListener("keydown", this.onKeyDown);
    }
    for (const code of keyCodes(name)) this.keyBindings.set(code, fn);
  }

  sfx(name) {
    playSfx(name);
  }

  start(level) {
    this.sfx("click");
    this.clear();
    this.level = level;
    this.playStartedAt = performance.now();
    this.log(`level-${level}`);
    this.phase = "play";
    this.buildPlay(level);
  }

  /** Header with title and timer; subclasses call it from buildPlay. */
  header(title, timeSec) {
    this.timeTotal = timeSec;
    this.timeLeft = timeSec;
    this.layer.add(this.add.rectangle(0, 0, W, 52, COLOURS.panel).setOrigin(0));
    this.text(20, 14, title, { size: 19, bold: true });
    this.timerText = this.text(W - 20, 14, "", { size: 19, bold: true, origin: 1 });
    this.timerBar = this.add.rectangle(0, 50, W, 4, COLOURS.accent).setOrigin(0);
    this.layer.add(this.timerBar);
    this.drawTimer();
  }

  drawTimer() {
    if (!this.timerText) return;
    const s = Math.max(0, Math.ceil(this.timeLeft));
    this.timerText.setText(`⏱ ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`);
    const f = this.timeTotal ? Math.max(0, this.timeLeft / this.timeTotal) : 0;
    this.timerBar.setSize(W * f, 4);
    this.timerBar.setFillStyle(f < 0.25 ? COLOURS.bad : f < 0.5 ? COLOURS.warn : COLOURS.accent);
  }

  update(_time, deltaMs) {
    if (this.phase === "howto") {
      this.howToLeft -= deltaMs / 1000;
      this.howToButton?.label.setText(howToLabel(this.howToLeft));
      if (this.howToLeft <= 0) this.closeHowTo();
      return;
    }
    if (this.phase !== "play") return;
    const dt = Math.min(deltaMs, 250) / 1000;
    this.timeLeft -= dt;
    this.drawTimer();
    this.tick?.(dt);
    if (this.timeLeft <= 0) this.timeUp();
  }

  log(type) {
    if (this.trail.length >= MAX_EVENTS) return;
    this.trail.push({ t: Math.round(performance.now() - this.startedAt), type });
  }

  /**
   * Clear win / lose card; Continue reports and closes. `won` null is
   * a neutral card for games the server scores (Red-Flag Hunt): no
   * verdict and no score, because the client doesn't know them.
   */
  finish(won, score, lines = []) {
    if (this.phase === "end") return;
    this.phase = "end";
    this.durationMs = Math.round(performance.now() - this.startedAt);
    this.score = Math.max(0, Math.min(1000, Math.round(score)));
    const neutral = won === null;
    this.log(neutral ? "end" : won ? "win" : "lose");
    this.sfx(neutral ? "good" : won ? "win" : "lose");
    this.onFinish?.();
    this.clear();
    this.timerText = null;
    this.text(W / 2, 70, neutral ? "📨" : won ? "✅" : "⌛", { size: 56, origin: 0.5 });
    this.text(W / 2, 160, won || neutral ? this.winTitle() : this.loseTitle(), {
      size: 28, bold: true, origin: 0.5, color: neutral ? "#e2e8f0" : won ? "#34d399" : "#f87171",
    });
    if (!neutral) this.text(W / 2, 210, `Score ${this.score} / 1000`, { size: 18, origin: 0.5 });
    lines.slice(0, 5).forEach((line, i) => {
      this.text(W / 2, 260 + i * 30, line, { size: 15, color: COLOURS.muted, origin: 0.5, wrap: 640, align: "center" });
    });
    this.button(W / 2 - 130, 450, 260, 56, "Continue", () => this.report());
    this.key("ENTER", () => this.phase === "end" && this.report());
  }

  report() {
    if (this.reported) return;
    this.reported = true;
    this.phase = "done";
    EventBus.emit(EVENTS.MINIGAME_RESULT, {
      gameId: this.gameId,
      score: this.score,
      durationMs: reportedDuration(this.durationMs, this.trail, MIN_REPORTED_MS),
      events: this.trail.slice(),
      ...this.resultExtra?.(), // e.g. Red-Flag Hunt's marked segments
    });
    this.scene.stop();
  }

  teardown() {
    if (this.onKeyDown) window.removeEventListener("keydown", this.onKeyDown);
    this.onKeyDown = null;
    this.keyBindings = null;
    this.scale.off("resize", this.onResize);
    this.onFinish?.();
  }

  // Subclass hooks.
  title() { return "Mini-game"; }
  /** @returns {{ steps: [icon: string, text: string][], controls?: string } | null} */
  howTo() { return null; }
  intro() { return ""; }
  levels() { return []; }
  winTitle() { return "Well done!"; }
  loseTitle() { return "Out of time"; }
  buildPlay() {}
  timeUp() { this.finish(false, 0); }
}
