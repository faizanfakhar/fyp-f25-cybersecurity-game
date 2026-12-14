// ============================================================
// RouterSetupGame.js — Router Setup mini-game (scenario #1).
// A make-believe router admin page: pick the safe value for each
// setting, then Save & reboot before the timer ends. Rules and
// scoring are in routerSetup.js (tested).
// ============================================================

import MiniGameScene, { W, COLOURS } from "./MiniGameScene";
import { LEVELS, createRound, choose, secureCount, isSecured, scoreRound } from "./routerSetup";

const ROW_H = 46;

export default class RouterSetupGame extends MiniGameScene {
  constructor() {
    super("RouterSetupGame");
  }

  title() {
    return `${this.params.brand ?? "Router"} admin page`;
  }

  intro() {
    return `A device called "${this.params.device ?? "Unknown"}" is on your Wi-Fi. Change every risky setting to its safe value, then Save & reboot. Wrong picks cost points; anything already safe should stay that way.`;
  }

  levels() {
    return Object.entries(LEVELS).map(([level, L]) => [Number(level), L.name, `${L.settings} settings · ${L.timeSec} s${L.settings > 6 ? " · one is already safe" : ""}`]);
  }

  winTitle() {
    return "Router locked down";
  }

  loseTitle() {
    return "Time's up: the neighbour is still on";
  }

  buildPlay(level) {
    this.round = createRound(level, { device: this.params.device });
    this.touched = new Set(); // rows show safe / risky colours only once the player has changed them
    this.header(`🛜 ${this.params.brand ?? "Router"} · ${this.params.ssid ?? "Home Wi-Fi"}`, this.round.timeSec);
    this.text(20, 64, `⚠ Unknown device connected: ${this.params.device ?? "Unknown"}`, { size: 15, color: "#fbbf24", bold: true });

    this.rows = this.round.settings.map((setting, i) => this.buildRow(setting, 92 + i * ROW_H));
    this.feedback = this.text(20, 92 + this.round.settings.length * ROW_H + 6, "Tap the safe option for each setting.", { size: 14, color: COLOURS.muted, wrap: 470 });
    this.progress = this.text(20, 510, "", { size: 15, bold: true });
    this.button(W - 240, 496, 220, 48, "Save & reboot", () => this.save());
    this.redraw();
  }

  buildRow(setting, y) {
    this.layer.add(this.add.rectangle(12, y, W - 24, ROW_H - 6, COLOURS.panel).setOrigin(0));
    this.text(24, y + 11, setting.label, { size: 15, bold: true, wrap: 210 });
    const n = setting.options.length;
    const gap = 6;
    const left = 250;
    const width = (W - 24 - left - gap * (n - 1)) / n;
    const buttons = setting.options.map((option, j) =>
      this.button(left + j * (width + gap), y + 4, width, ROW_H - 14, option.text, () => this.pick(setting, option.id), {
        fill: COLOURS.line,
        color: "#e2e8f0",
        size: 13,
      }),
    );
    return { setting, buttons };
  }

  pick(setting, optionId) {
    if (this.phase !== "play") return;
    const before = this.round.mistakes;
    this.round = choose(this.round, setting.id, optionId);
    this.touched.add(setting.id);
    const mistake = this.round.mistakes > before;
    this.log(mistake ? "mistake" : "pick");
    this.feedback.setText(`${mistake ? "✗" : "✓"} ${setting.label}: ${setting.why}`);
    this.feedback.setColor(mistake ? "#f87171" : "#34d399");
    this.redraw();
  }

  redraw() {
    for (const { setting, buttons } of this.rows) {
      setting.options.forEach((option, j) => {
        const selected = this.round.values[setting.id] === option.id;
        if (!selected) buttons[j].setStyle(COLOURS.line, "#cbd5e1");
        else if (!this.touched.has(setting.id)) buttons[j].setStyle(COLOURS.accent, "#020617");
        else if (option.id === setting.secure) buttons[j].setStyle(COLOURS.good, "#022c22");
        else buttons[j].setStyle(COLOURS.warn, "#1c1917");
      });
    }
    this.progress.setText(`Safe: ${secureCount(this.round)} / ${this.round.settings.length}   Mistakes: ${this.round.mistakes}`);
  }

  save() {
    if (this.phase !== "play") return;
    if (!isSecured(this.round)) {
      const left = this.round.settings.length - secureCount(this.round);
      this.log("save-early");
      this.feedback.setText(`${left} setting${left === 1 ? " is" : "s are"} still risky. Check the ones you have not changed.`);
      this.feedback.setColor("#fbbf24");
      return;
    }
    this.finish(true, scoreRound(this.round, this.timeLeft), [
      `${this.round.mistakes} mistake${this.round.mistakes === 1 ? "" : "s"} · ${Math.ceil(this.timeLeft)} s to spare`,
      `${this.params.device ?? "The unknown device"} was blocked and the new settings are saved.`,
      "At home: do the same on your real router's admin page.",
    ]);
  }

  timeUp() {
    this.finish(false, scoreRound(this.round, 0), [
      `${secureCount(this.round)} of ${this.round.settings.length} settings were made safe.`,
      "Factory settings are the first thing a nosy neighbour tries.",
    ]);
  }
}
