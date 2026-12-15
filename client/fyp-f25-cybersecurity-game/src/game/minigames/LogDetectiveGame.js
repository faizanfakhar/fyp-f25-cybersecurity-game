// ============================================================
// LogDetectiveGame.js — Log Detective mini-game (scenario #17).
// A SIEM console: log lines in time order. Tap a line to mark it as
// part of the attack; tap a source or user to highlight every line
// that shares it and follow the chain. Escalate before the timer
// ends. The server checks the marks; the debrief explains each line.
// Rules in logDetective.js (tested).
// ============================================================

import MiniGameScene, { W, COLOURS } from "./MiniGameScene";
import { LEVELS, createRound, toggleMark, setPivot, pivotIds, resultExtra } from "./logDetective";

const TOP = 112;
const BOTTOM = 482;
const LEVEL_COLOURS = { info: "#60a5fa", warning: "#fbbf24", critical: "#f87171" };
const MARK = 0xdc2626;
const PIVOT = 0x22d3ee;

export default class LogDetectiveGame extends MiniGameScene {
  constructor() {
    super("LogDetectiveGame");
  }

  title() {
    return "Log Detective";
  }

  intro() {
    return "The SIEM has collected the events. Mark every line that belongs to the attack, then escalate. False alarms cost half a hit.";
  }

  howTo() {
    return {
      steps: [
        ["🔎", "Read the log from top to bottom: it is in time order, like the attack."],
        ["🧵", "Tap a source address or a user to highlight all their lines. Attacks leave a chain."],
        ["🚩", "Tap a line to mark it as part of the attack. Tap again to unmark."],
        ["📤", "Press Escalate when you're done. Blocked connections are a control working, not an attack."],
      ],
      controls: "Mouse or touch · Keyboard: ↑ ↓ choose a line, Space mark, S follow its source, U follow its user, Enter escalate",
    };
  }

  levels() {
    return Object.entries(LEVELS).map(([level, L]) => [Number(level), L.name, L.detail]);
  }

  buildPlay(level) {
    this.round = createRound(this.params.hunt, level);
    this.cursor = 0;
    const { app = "SIEM", case: caseName } = this.round.header;
    this.header(`🖥 ${app}${caseName ? ` · ${caseName}` : ""}`, this.round.timeSec);
    this.text(20, 62, "Tap a line to mark it 🚩 · tap a source or user to follow it", { size: 13, color: COLOURS.muted });
    this.count = this.text(W - 20, 62, "", { size: 13, color: COLOURS.muted, origin: 1 });

    // Column layout (Hard drops the severity column).
    const cols = [["time", 74]];
    if (this.round.showLevel) cols.push(["level", 70]);
    cols.push(["source", 118], ["user", 92], ["event", 0]);
    let x = 28;
    this.cols = cols.map(([field, w]) => {
      const col = { field, x, w: w || W - 24 - x - 30 };
      x += w;
      return col;
    });
    for (const c of this.cols) this.text(c.x, 88, c.field.toUpperCase(), { size: 11, color: COLOURS.muted, bold: true });

    const n = Math.max(1, this.round.rows.length);
    const rowH = Math.min(44, Math.floor((BOTTOM - TOP) / n) - 3);
    const size = rowH >= 36 ? 13 : 12;
    this.rows = this.round.rows.map((row, i) => {
      const y = TOP + i * (rowH + 3);
      const box = this.add.rectangle(20, y, W - 40, rowH, COLOURS.panel).setOrigin(0).setInteractive({ useHandCursor: true });
      box.on("pointerup", () => this.mark(row.id, i));
      this.layer.add(box);
      const cells = {};
      for (const c of this.cols) {
        const value = c.field === "level" ? row.level.toUpperCase() : row[c.field];
        const color = c.field === "level" ? LEVEL_COLOURS[row.level] ?? COLOURS.text : COLOURS.text;
        const t = this.text(c.x, y + 4, value, { size, color, wrap: c.w - 6 });
        if (t.height > rowH - 4) t.setFontSize(size - 1);
        cells[c.field] = t;
        if (c.field === "source" || c.field === "user") {
          // A chip on top of the row: tapping it follows that value instead of marking.
          t.setInteractive({ useHandCursor: true });
          t.setStyle({ backgroundColor: "#0f172a" });
          t.on("pointerup", () => this.follow(c.field, row[c.field]));
        }
      }
      const flag = this.text(W - 30, y + rowH / 2 - 9, "", { size: 15, origin: 1 });
      return { id: row.id, row, box, flag, cells };
    });

    this.button(W - 250, 496, 230, 48, "Escalate", () => this.submit());
    this.key("UP", () => this.move(-1));
    this.key("DOWN", () => this.move(1));
    this.key("SPACE", () => this.rows[this.cursor] && this.mark(this.rows[this.cursor].id, this.cursor));
    this.key("S", () => this.rows[this.cursor] && this.follow("source", this.rows[this.cursor].row.source));
    this.key("U", () => this.rows[this.cursor] && this.follow("user", this.rows[this.cursor].row.user));
    this.key("ENTER", () => this.submit());
    this.redraw();
  }

  move(d) {
    if (this.phase !== "play" || !this.rows.length) return;
    this.cursor = (this.cursor + d + this.rows.length) % this.rows.length;
    this.sfx("tick");
    this.redraw();
  }

  mark(id, index) {
    if (this.phase !== "play") return;
    this.cursor = index;
    this.round = toggleMark(this.round, id);
    const on = this.round.marked.includes(id);
    this.log(on ? "mark" : "unmark");
    this.sfx(on ? "click" : "tick");
    this.redraw();
  }

  follow(field, value) {
    if (this.phase !== "play") return;
    this.round = setPivot(this.round, field, value);
    this.log("pivot");
    this.sfx("tick");
    this.redraw();
  }

  redraw() {
    const lit = new Set(pivotIds(this.round));
    this.rows.forEach((r, i) => {
      const on = this.round.marked.includes(r.id);
      r.box.setFillStyle(on ? 0x450a0a : lit.has(r.id) ? 0x083344 : COLOURS.panel);
      const stroke = i === this.cursor ? 0xfacc15 : on ? MARK : lit.has(r.id) ? PIVOT : COLOURS.line;
      r.box.setStrokeStyle(i === this.cursor || on || lit.has(r.id) ? 2 : 1, stroke);
      r.flag.setText(on ? "🚩" : "");
      for (const field of ["source", "user"]) {
        const active = this.round.pivot?.field === field && this.round.pivot.value === r.row[field];
        r.cells[field]?.setColor(active ? "#22d3ee" : COLOURS.text);
      }
    });
    const p = this.round.pivot;
    this.count.setText(`${this.round.marked.length} marked${p ? ` · following ${p.value}` : ""}`);
  }

  submit() {
    if (this.phase !== "play") return;
    this.log("escalate");
    this.end(`You escalated ${this.round.marked.length} line${this.round.marked.length === 1 ? "" : "s"}.`);
  }

  timeUp() {
    this.log("time-up");
    this.end(`Time's up. You had marked ${this.round.marked.length}.`);
  }

  end(line) {
    this.finish(null, 0, [line, "The incident team checks your lines; the debrief explains every one."]);
  }

  resultExtra() {
    return resultExtra(this.round);
  }

  winTitle() {
    return "Escalated";
  }
}
