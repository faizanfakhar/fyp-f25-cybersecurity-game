// ============================================================
// NetworkIsolatorGame.js — Network Isolator mini-game (scenario #22).
// A strategy puzzle on the hospital network map. Ransomware starts
// on one PC; each turn you cut a few links, then it spreads one hop
// along every link still standing. Protect the critical systems
// (gold rings) first. Rules in networkIsolator.js (tested).
// ============================================================

import MiniGameScene, { W, COLOURS } from "./MiniGameScene";
import { LEVELS, NODES, LINKS, CRITICAL, createRound, cutLink, spread, runOut, frontier, savedCounts, scoreRound, isWin } from "./networkIsolator";

const MAP_Y = 30; // node y values are offset into the play area
const NODE_R = 18;
const ICONS = { pc: "🖥", net: "📶", switch: "🔀", critical: "⭐" };

export default class NetworkIsolatorGame extends MiniGameScene {
  constructor() {
    super("NetworkIsolatorGame");
  }

  title() {
    return "Network Isolator";
  }

  intro() {
    return "Ransomware is spreading through the hospital network. Cut links to keep it away from the patient monitors, pharmacy and records.";
  }

  howTo() {
    return {
      steps: [
        ["☣", "The red machine is infected. Every turn the infection crosses every link still standing."],
        ["✂", "Tap a link to cut it. You get a few cuts each turn."],
        ["⭐", "Gold-ringed systems are critical: lose one and you lose. Saving the rest adds points."],
        ["⏩", "Press Spread when your cuts are done, or wait for the turn timer. Cut close to the critical systems if you can't cut at the source."],
      ],
      controls: "Mouse or touch · Keyboard: ← → choose a link, Enter cut it, Space spread now",
    };
  }

  levels() {
    return Object.entries(LEVELS).map(([level, L]) => [Number(level), L.name, L.detail]);
  }

  buildPlay(level) {
    this.round = createRound(level, this.params);
    this.turnLeft = this.round.turnSec * 2; // the first turn doubles as time to read the map
    this.focus = 0;
    this.header("🏥 City Hospital network", this.round.timeSec);
    this.status = this.text(20, 62, "", { size: 14 });
    this.button(W - 170, 60, 150, 34, "⏩ Spread", () => this.endTurn(), { size: 15 });

    const pos = Object.fromEntries(NODES.map((n) => [n.id, { x: n.x, y: n.y + MAP_Y }]));
    this.pos = pos;
    this.lines = this.add.graphics();
    this.layer.add(this.lines);

    // Invisible, rotated hit strips along each link: tap to cut.
    this.hits = LINKS.map((l) => {
      const a = pos[l.a];
      const b = pos[l.b];
      const len = Math.hypot(b.x - a.x, b.y - a.y) - NODE_R * 2;
      const hit = this.add
        .rectangle((a.x + b.x) / 2, (a.y + b.y) / 2, Math.max(10, len), 22, 0xffffff, 0.001)
        .setRotation(Math.atan2(b.y - a.y, b.x - a.x))
        .setInteractive({ useHandCursor: true });
      hit.on("pointerup", () => this.cut(l.id));
      hit.on("pointerover", () => {
        this.hover = l.id;
        this.draw();
      });
      hit.on("pointerout", () => {
        if (this.hover === l.id) this.hover = null;
        this.draw();
      });
      this.layer.add(hit);
      return hit;
    });

    this.nodes = NODES.map((n) => {
      const p = pos[n.id];
      const ring = this.add.circle(p.x, p.y, NODE_R + 5).setStrokeStyle(n.kind === "critical" ? 3 : 0, 0xfacc15);
      const dot = this.add.circle(p.x, p.y, NODE_R, COLOURS.panel).setStrokeStyle(2, COLOURS.line);
      const icon = this.add.text(p.x, p.y, ICONS[n.kind], { fontSize: "16px" }).setOrigin(0.5);
      const label = this.add.text(p.x, p.y + NODE_R + 4, n.label, { fontFamily: "system-ui", fontSize: "11px", color: "#cbd5e1", align: "center" }).setOrigin(0.5, 0);
      this.layer.add([ring, dot, icon, label]);
      return { id: n.id, dot, icon, kind: n.kind };
    });

    this.key("LEFT", () => this.cycle(-1));
    this.key("RIGHT", () => this.cycle(1));
    this.key("ENTER", () => this.focusLink() && this.cut(this.focusLink()));
    this.key("SPACE", () => this.endTurn());
    this.draw();
  }

  /** Links the keyboard can pick: every link still standing. */
  standing() {
    return LINKS.filter((l) => !this.round.cut.includes(l.id)).map((l) => l.id);
  }

  focusLink() {
    const list = this.standing();
    return list.length ? list[((this.focus % list.length) + list.length) % list.length] : null;
  }

  cycle(d) {
    if (this.phase !== "play") return;
    this.focus += d;
    this.keyboardUsed = true;
    this.sfx("tick");
    this.draw();
  }

  cut(linkId) {
    if (this.phase !== "play") return;
    const next = cutLink(this.round, linkId);
    if (next === this.round) {
      this.sfx("bad");
      return;
    }
    this.round = next;
    this.log("cut");
    this.sfx("click");
    this.draw();
    if (this.round.over) this.time.delayedCall(500, () => this.end());
    else if (this.round.cutsLeft === 0) this.turnLeft = Math.min(this.turnLeft, 1.2); // nothing left to do: spread soon
  }

  endTurn() {
    if (this.phase !== "play" || this.round.over) return;
    const before = new Set(this.round.infected);
    this.round = spread(this.round);
    this.turnLeft = this.round.turnSec;
    const fresh = this.round.infected.filter((id) => !before.has(id));
    this.log("spread");
    if (fresh.length) {
      this.sfx(fresh.some((id) => CRITICAL.includes(id)) ? "alarm" : "bad");
      for (const n of this.nodes) {
        if (fresh.includes(n.id)) this.tweens.add({ targets: n.dot, scale: 1.4, yoyo: true, duration: 180 });
      }
    }
    this.draw();
    if (this.round.over) this.time.delayedCall(600, () => this.end());
  }

  draw() {
    const g = this.lines;
    g.clear();
    const inf = new Set(this.round.infected);
    const hot = new Set(frontier(this.round));
    const focus = this.keyboardUsed ? this.focusLink() : null;
    for (const l of LINKS) {
      const a = this.pos[l.a];
      const b = this.pos[l.b];
      const isCut = this.round.cut.includes(l.id);
      const both = inf.has(l.a) && inf.has(l.b);
      let colour = 0x64748b;
      let width = 3;
      if (isCut) colour = 0x334155;
      else if (hot.has(l.id)) [colour, width] = [0xf97316, 5];
      else if (both) colour = 0x7f1d1d;
      if (!isCut && (l.id === this.hover || l.id === focus)) [colour, width] = [0x22d3ee, 6];
      g.lineStyle(width, colour, isCut ? 0.5 : 1);
      if (isCut) {
        // Dashed, with a gap in the middle where it was cut.
        const steps = 10;
        for (let i = 0; i < steps; i += 2) {
          if (i === 4) continue;
          g.lineBetween(a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps, a.x + ((b.x - a.x) * (i + 1)) / steps, a.y + ((b.y - a.y) * (i + 1)) / steps);
        }
      } else {
        g.lineBetween(a.x, a.y, b.x, b.y);
      }
    }
    for (const n of this.nodes) {
      const sick = inf.has(n.id);
      n.dot.setFillStyle(sick ? 0xb91c1c : n.kind === "critical" ? 0x422006 : COLOURS.panel);
      n.dot.setStrokeStyle(2, sick ? 0xfca5a5 : COLOURS.line);
      n.icon.setText(sick ? "☣" : ICONS[n.kind]);
    }
    const s = savedCounts(this.round);
    this.status.setText(
      `Turn ${this.round.turn} · ✂ cuts left ${this.round.cutsLeft} · spreads in ${Math.max(0, Math.ceil(this.turnLeft))} s · ⭐ safe ${s.critical}/${s.criticalTotal}`,
    );
  }

  tick(dt) {
    if (this.round.over) return;
    this.turnLeft -= dt;
    if (this.turnLeft <= 0) this.endTurn();
    else this.draw();
  }

  timeUp() {
    this.round = runOut(this.round);
    this.draw();
    this.end();
  }

  end() {
    if (this.phase !== "play") return;
    const s = savedCounts(this.round);
    this.finish(isWin(this.round), scoreRound(this.round), [
      `Critical systems safe: ${s.critical} of ${s.criticalTotal} · other machines saved: ${s.others} of ${s.othersTotal}.`,
      isWin(this.round) ? "Patients' systems stayed online while IT cleaned up." : "A critical system was encrypted: care slowed down across the hospital.",
    ]);
  }

  winTitle() {
    return "Outbreak contained";
  }

  loseTitle() {
    return "Critical systems lost";
  }
}
