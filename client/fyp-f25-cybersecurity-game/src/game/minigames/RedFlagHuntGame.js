// ============================================================
// RedFlagHuntGame.js — Red-Flag Hunt mini-game (scenario #10).
// A phishing email (or web page) split into lines: tap every line
// that is a warning sign before the timer ends, then Report. The
// server checks the marks; the debrief shows which were right.
// Rules in redFlagHunt.js (tested).
// ============================================================

import MiniGameScene, { W, COLOURS } from "./MiniGameScene";
import { LEVELS, createRound, toggleMark, resultExtra, fitFontSize } from "./redFlagHunt";

const TOP = 92;
const BOTTOM = 482;
const MARK = 0xdc2626;

export default class RedFlagHuntGame extends MiniGameScene {
  constructor() {
    super("RedFlagHuntGame");
  }

  title() {
    return "Red-Flag Hunt";
  }

  intro() {
    return "Tap every line of this message that is a warning sign. Tap again to unmark. Each sign you catch scores; each false alarm costs half a sign. Report before the time runs out.";
  }

  levels() {
    return Object.entries(LEVELS).map(([level, L]) => [Number(level), L.name, `${L.timeSec} seconds`]);
  }

  buildPlay(level) {
    this.round = createRound(this.params.hunt, level);
    const app = this.round.header.app ?? (this.round.kind === "webpage" ? "Browser" : "Inbox");
    this.header(`${this.round.kind === "webpage" ? "🌐" : "✉️"} ${app}`, this.round.timeSec);
    this.text(20, 62, "Tap the warning signs", { size: 14, color: COLOURS.muted });
    this.count = this.text(W - 20, 62, "", { size: 14, color: COLOURS.muted, origin: 1 });

    const size = fitFontSize(this.round.segments, { width: W - 80, height: BOTTOM - TOP });
    let y = TOP;
    this.rows = this.round.segments.map((seg) => {
      const label = this.text(40, y + 6, seg.text, { size, wrap: W - 80, color: "#0f172a" });
      const h = label.height + 12;
      const box = this.add.rectangle(24, y, W - 48, h, 0xf8fafc).setOrigin(0).setStrokeStyle(2, 0xcbd5e1).setInteractive({ useHandCursor: true });
      const flag = this.text(W - 34, y + h / 2 - 10, "", { size: 16, origin: 1 });
      box.on("pointerup", () => this.mark(seg.id));
      this.layer.addAt(box, this.layer.getIndex(label));
      y += h + 6;
      return { id: seg.id, box, flag };
    });

    this.button(W - 220, 496, 200, 48, "Report", () => this.submit());
    this.redraw();
  }

  mark(id) {
    if (this.phase !== "play") return;
    this.round = toggleMark(this.round, id);
    this.log(this.round.marked.includes(id) ? "mark" : "unmark");
    this.redraw();
  }

  redraw() {
    for (const row of this.rows) {
      const on = this.round.marked.includes(row.id);
      row.box.setFillStyle(on ? 0xfee2e2 : 0xf8fafc);
      row.box.setStrokeStyle(2, on ? MARK : 0xcbd5e1);
      row.flag.setText(on ? "🚩" : "");
    }
    this.count.setText(`${this.round.marked.length} marked`);
  }

  submit() {
    if (this.phase !== "play") return;
    this.log("report");
    this.end(`You marked ${this.round.marked.length} warning sign${this.round.marked.length === 1 ? "" : "s"}.`);
  }

  // Time's up: whatever is marked is reported.
  timeUp() {
    this.log("time-up");
    this.end(`Time's up. You marked ${this.round.marked.length}.`);
  }

  end(line) {
    this.finish(null, 0, [line, "The server checks your marks; the debrief shows every sign."]);
  }

  resultExtra() {
    return resultExtra(this.round);
  }

  winTitle() {
    return "Report sent";
  }
}
