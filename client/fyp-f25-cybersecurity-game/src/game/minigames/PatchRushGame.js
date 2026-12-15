// ============================================================
// PatchRushGame.js — Patch Rush mini-game (scenario #23).
// Drag-and-drop matching: flaws on the ward's devices on the left,
// a pile of fixes on the right (some are traps). Drag a fix onto the
// flaw it solves, or tap a fix and then a flaw. Submit before the
// shift starts. The server checks the pairs; the debrief shows the
// right fix for each flaw. Rules in patchRush.js (tested).
// ============================================================

import MiniGameScene, { W, COLOURS } from "./MiniGameScene";
import { LEVELS, createRound, place, unplace, flawOf, allPlaced, resultExtra } from "./patchRush";

const TOP = 92;
const BOTTOM = 482;
const LEFT_W = 410;
const RIGHT_X = 448;
const RIGHT_W = W - RIGHT_X - 20;

export default class PatchRushGame extends MiniGameScene {
  constructor() {
    super("PatchRushGame");
  }

  title() {
    return "Patch Rush";
  }

  intro() {
    return "The ward's devices have known flaws. Match each flaw with the fix that really solves it before the shift starts. Some fixes are traps.";
  }

  howTo() {
    return {
      steps: [
        ["🩺", "Left: a flaw on one of the ward's devices. Right: a pile of fixes."],
        ["🖐", "Drag a fix onto the flaw it solves, or tap a fix and then tap the flaw."],
        ["🪤", "Some fixes are traps that make things worse. Leave them in the pile."],
        ["✅", "Submit when every flaw has a fix. On Hard every drop is final."],
      ],
      controls: "Mouse or touch · Keyboard: ↑ ↓ choose a fix, 1–8 drop it on that flaw, Enter submit",
    };
  }

  levels() {
    return Object.entries(LEVELS).map(([level, L]) => [Number(level), L.name, L.detail]);
  }

  buildPlay(level) {
    this.round = createRound(this.params.match, level);
    this.selected = null;
    this.header("💉 Ward patch list", this.round.timeSec);
    this.text(20, 62, this.round.locked ? "Drag a fix onto each flaw · drops are final" : "Drag a fix onto each flaw · drag again to move it", { size: 13, color: COLOURS.muted });
    this.count = this.text(W - 20, 62, "", { size: 13, color: COLOURS.muted, origin: 1 });

    const nf = Math.max(1, this.round.flaws.length);
    const fh = Math.floor((BOTTOM - TOP) / nf) - 6;
    this.flawCards = this.round.flaws.map((f, i) => {
      const y = TOP + i * (fh + 6);
      const box = this.add.rectangle(20, y, LEFT_W, fh, COLOURS.panel).setOrigin(0).setStrokeStyle(1, COLOURS.line).setInteractive({ useHandCursor: true });
      box.on("pointerup", () => this.tapFlaw(f.id));
      this.layer.add(box);
      this.text(30, y + 6, `${i + 1}. ${f.device}`, { size: 12, bold: true, color: "#fbbf24" });
      this.text(30, y + 22, f.text, { size: 13, wrap: LEFT_W - 20 });
      const slot = this.text(30, y + fh - 20, "", { size: 12, color: "#67e8f9", wrap: LEFT_W - 20 });
      return { id: f.id, box, slot, y, h: fh };
    });

    const nx = Math.max(1, this.round.fixes.length);
    const xh = Math.min(56, Math.floor((BOTTOM - TOP) / nx) - 6);
    this.fixCards = this.round.fixes.map((x, i) => {
      const y = TOP + i * (xh + 6);
      const card = this.add.container(RIGHT_X, y);
      const bg = this.add.rectangle(0, 0, RIGHT_W, xh, 0xe0f2fe).setOrigin(0).setStrokeStyle(2, 0x7dd3fc).setInteractive({ useHandCursor: true });
      const label = this.add.text(10, 6, x.text, { fontFamily: "system-ui", fontSize: "13px", color: "#0c4a6e", wordWrap: { width: RIGHT_W - 20 } });
      card.add([bg, label]);
      this.layer.add(card);
      bg.on("pointerdown", (pointer) => this.grab(x.id, pointer));
      return { id: x.id, card, bg, home: { x: RIGHT_X, y }, h: xh };
    });

    // Dragging is tracked on the scene so it works the same for mouse and touch.
    this.input.on("pointermove", this.onMove, this);
    this.input.on("pointerup", this.onDrop, this);
    this.events.once("shutdown", () => {
      this.input.off("pointermove", this.onMove, this);
      this.input.off("pointerup", this.onDrop, this);
    });

    this.button(W - 250, 496, 230, 48, "Submit patches", () => this.submit());
    this.key("UP", () => this.cycle(-1));
    this.key("DOWN", () => this.cycle(1));
    this.round.flaws.forEach((f, i) => i < 9 && this.key(String(i + 1), () => this.selected && this.drop(f.id, this.selected)));
    this.key("ENTER", () => this.submit());
    this.redraw();
  }

  /** Screen pointer → design space. */
  local(pointer) {
    return { x: (pointer.x - this.root.x) / this.uiScale, y: (pointer.y - this.root.y) / this.uiScale };
  }

  grab(fixId, pointer) {
    if (this.phase !== "play") return;
    if (this.round.locked && flawOf(this.round, fixId)) return;
    const p = this.local(pointer);
    const card = this.fixCards.find((c) => c.id === fixId);
    this.drag = { fixId, card, dx: p.x - card.card.x, dy: p.y - card.card.y, start: p, moved: false };
    this.layer.bringToTop(card.card);
  }

  onMove(pointer) {
    if (!this.drag || !pointer.isDown) return;
    const p = this.local(pointer);
    if (Math.hypot(p.x - this.drag.start.x, p.y - this.drag.start.y) > 8) this.drag.moved = true;
    if (this.drag.moved) this.drag.card.card.setPosition(p.x - this.drag.dx, p.y - this.drag.dy);
  }

  onDrop(pointer) {
    const drag = this.drag;
    this.drag = null;
    if (!drag || this.phase !== "play") return;
    if (!drag.moved) {
      // A tap selects the fix; the next tap on a flaw places it.
      this.selected = this.selected === drag.fixId ? null : drag.fixId;
      this.sfx("tick");
      this.redraw();
      return;
    }
    const p = this.local(pointer);
    const target = this.flawCards.find((f) => p.x >= 20 && p.x <= 20 + LEFT_W && p.y >= f.y && p.y <= f.y + f.h);
    if (target) this.drop(target.id, drag.fixId);
    else this.redraw(); // back to where it belongs
  }

  tapFlaw(flawId) {
    if (this.phase !== "play" || this.drag?.moved) return; // a drag is dropped by onDrop
    if (this.selected) this.drop(flawId, this.selected);
    else if (this.round.placed[flawId] && !this.round.locked) {
      this.round = unplace(this.round, flawId);
      this.log("unplace");
      this.sfx("tick");
      this.redraw();
    }
  }

  drop(flawId, fixId) {
    const next = place(this.round, flawId, fixId);
    if (next === this.round) {
      this.sfx("bad");
      this.redraw();
      return;
    }
    this.round = next;
    this.selected = null;
    this.log("place");
    this.sfx("click");
    this.redraw();
  }

  cycle(d) {
    if (this.phase !== "play") return;
    const free = this.round.fixes.map((x) => x.id);
    const i = Math.max(0, free.indexOf(this.selected));
    this.selected = free[(i + d + free.length) % free.length];
    this.sfx("tick");
    this.redraw();
  }

  redraw() {
    // A fix on a flaw sits in that flaw's slot; the rest stay in the pile.
    for (const c of this.fixCards) {
      const on = flawOf(this.round, c.id);
      const flaw = on && this.flawCards.find((f) => f.id === on);
      c.card.setVisible(!on);
      c.card.setPosition(c.home.x, c.home.y);
      c.bg.setStrokeStyle(c.id === this.selected ? 4 : 2, c.id === this.selected ? 0xfacc15 : 0x7dd3fc);
      if (flaw) flaw.slot.setText(`🔧 ${this.round.fixes.find((x) => x.id === c.id).text}`);
    }
    for (const f of this.flawCards) {
      const has = Boolean(this.round.placed[f.id]);
      if (!has) f.slot.setText(this.selected ? "⬅ tap to drop the selected fix here" : "Drop a fix here");
      f.slot.setColor(has ? "#67e8f9" : COLOURS.muted);
      f.box.setStrokeStyle(has ? 2 : 1, has ? 0x0891b2 : COLOURS.line);
    }
    const n = Object.keys(this.round.placed).length;
    this.count.setText(`${n} of ${this.round.flaws.length} patched${allPlaced(this.round) ? " · ready to submit" : ""}`);
  }

  submit() {
    if (this.phase !== "play") return;
    this.log("submit");
    this.end(`You patched ${Object.keys(this.round.placed).length} of ${this.round.flaws.length} flaws.`);
  }

  timeUp() {
    this.log("time-up");
    this.end(`The shift started. ${Object.keys(this.round.placed).length} of ${this.round.flaws.length} flaws were patched.`);
  }

  end(line) {
    this.finish(null, 0, [line, "The biomedical team checks your fixes; the debrief shows the right one for each flaw."]);
  }

  resultExtra() {
    return resultExtra(this.round);
  }

  winTitle() {
    return "Patches submitted";
  }
}
