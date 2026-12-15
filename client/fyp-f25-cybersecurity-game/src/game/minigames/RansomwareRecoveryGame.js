// ============================================================
// RansomwareRecoveryGame.js — Ransomware Recovery mini-game (#11).
// Three steps under one timer: contain, find patient zero, restore
// the right backup. Rules and scoring in ransomwareRecovery.js.
// ============================================================

import MiniGameScene, { W, COLOURS } from "./MiniGameScene";
import { LEVELS, STEPS, createRound, choose, isDone, scoreRound } from "./ransomwareRecovery";

const TITLES = {
  contain: "1 · Contain it: what do you do first with the infected machine?",
  find: "2 · Find patient zero: which machine started encrypting first?",
  restore: "3 · Restore: which backup do you restore from?",
};

export default class RansomwareRecoveryGame extends MiniGameScene {
  constructor() {
    super("RansomwareRecoveryGame");
  }

  title() {
    return "Ransomware Recovery";
  }

  intro() {
    const file = this.params.file ? `"${this.params.file}" was a program. ` : "";
    return `${file}Files across the office are turning into .locked. Contain the attack, find the first infected machine and restore a clean backup before time runs out. Wrong picks cost points.`;
  }

  levels() {
    return Object.entries(LEVELS).map(([level, L]) => [Number(level), L.name, `${L.timeSec} s · ${L.machines} machines · ${L.backups} backups`]);
  }

  winTitle() {
    return "Attack contained";
  }

  loseTitle() {
    return "The encryption spread";
  }

  buildPlay(level) {
    this.round = createRound(level);
    this.timeLeftSaved = undefined; // the scene object is reused between runs
    this.drawStep();
  }

  drawStep() {
    this.clear();
    this.header("🔒 Your files are encrypted!", this.timeTotal || this.round.timeSec);
    if (this.timeLeftSaved !== undefined) this.timeLeft = this.timeLeftSaved;
    const step = STEPS[this.round.step];
    // Progress pips.
    STEPS.forEach((s, i) => {
      const done = i < this.round.step;
      const box = this.add.rectangle(20 + i * 120, 64, 110, 8, done ? COLOURS.good : i === this.round.step ? COLOURS.accent : COLOURS.line).setOrigin(0);
      this.layer.add(box);
    });
    this.text(20, 82, TITLES[step], { size: 16, bold: true, wrap: W - 40 });

    const top = 120;
    if (step === "contain") {
      this.round.contain.forEach((o, i) => this.option(20, top + i * 62, W - 40, 52, o.text, o.id));
    } else if (step === "find") {
      const cols = 2;
      const w = (W - 40 - 10) / cols;
      this.round.machines.forEach((m, i) => {
        const x = 20 + (i % cols) * (w + 10);
        const y = top + Math.floor(i / cols) * 70;
        const detail = m.firstLocked ? `first .locked file ${m.firstLocked} · ${m.files.toLocaleString()} files` : "no locked files";
        this.option(x, y, w, 60, `🖥 ${m.name}\n${detail}`, m.id, m.firstLocked ? "#fca5a5" : "#94a3b8");
      });
    } else {
      this.round.backups.forEach((b, i) => this.option(20, top + i * 62, W - 40, 52, `💾 ${b.text}  ·  ${b.note}`, b.id));
    }

    const fb = this.round.feedback;
    this.feedback = this.text(20, 488, fb ? `${fb.ok ? "✅" : "❌"} ${fb.why}` : "", {
      size: 14, wrap: W - 40, color: fb?.ok ? "#6ee7b7" : "#fca5a5",
    });
  }

  option(x, y, w, h, label, id, color = "#e2e8f0") {
    const box = this.add.rectangle(x, y, w, h, COLOURS.panel).setOrigin(0).setStrokeStyle(1, COLOURS.line).setInteractive({ useHandCursor: true });
    box.on("pointerover", () => box.setStrokeStyle(2, COLOURS.accent));
    box.on("pointerout", () => box.setStrokeStyle(1, COLOURS.line));
    box.on("pointerup", () => this.pick(id));
    this.layer.add(box);
    const [first, ...rest] = label.split("\n");
    this.text(x + 14, y + (rest.length ? 8 : h / 2 - 10), first, { size: 15, bold: Boolean(rest.length), wrap: w - 28 });
    if (rest.length) this.text(x + 14, y + 32, rest.join(" "), { size: 13, color, wrap: w - 28 });
  }

  pick(id) {
    if (this.phase !== "play") return;
    const before = this.round.step;
    this.round = choose(this.round, id);
    this.log(this.round.step > before ? `step-${STEPS[before]}` : "wrong");
    if (isDone(this.round)) {
      const score = scoreRound(this.round, this.timeLeft);
      const mistakes = this.round.wrong.reduce((a, b) => a + b, 0);
      // Won = contained in time; the server judges the score against its own bar.
      this.finish(true, score, [
        mistakes ? `${mistakes} wrong pick${mistakes === 1 ? "" : "s"} along the way.` : "No wrong picks.",
        "Offline, tested backups are what make ransomware survivable.",
      ]);
      return;
    }
    this.timeLeftSaved = this.timeLeft;
    this.drawStep();
  }

  timeUp() {
    this.finish(false, scoreRound(this.round, 0), [`You finished ${this.round.step} of 3 steps.`, "Disconnect first: every minute online spreads the encryption."]);
  }
}
