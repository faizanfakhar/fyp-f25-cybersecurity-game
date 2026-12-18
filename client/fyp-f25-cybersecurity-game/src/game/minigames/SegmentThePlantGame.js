// ============================================================
// SegmentThePlantGame.js — Segment the Plant (scenario #26).
// A plant network map with office (IT) machines on the left and
// control systems (OT) on the right. Tap links to put firewalls on
// them and tap shared servers to move them into the DMZ, then run
// the attack: the attacker's route animates hop by hop and shows
// whether it reaches the control systems. Rules in segmentPlant.js.
// ============================================================

import MiniGameScene, { W, COLOURS } from "./MiniGameScene";
import { LEVELS, createRound, toggleFirewall, toggleDmz, attack, brokenFlows, scoreRound, isWin } from "./segmentPlant";
import { shakeCamera } from "../systems/motion";

const NODE_R = 19;
const MAP_TOP = 96;
const MAP_BOTTOM = 446;
const ZONES = [
  { label: "OFFICE (IT)", x: 12, w: 268, colour: 0x1e3a8a },
  { label: "DMZ", x: 300, w: 160, colour: 0x713f12 },
  { label: "CONTROL SYSTEMS (OT)", x: 480, w: 268, colour: 0x134e4a },
];
const HOP_MS = 380;

export default class SegmentThePlantGame extends MiniGameScene {
  constructor() {
    super("SegmentThePlantGame");
  }

  title() {
    return "Segment the Plant";
  }

  intro() {
    return "An attacker is inside the office network. Keep it away from the control systems without stopping the plant from working.";
  }

  howTo() {
    return {
      steps: [
        ["🦠", "The attacker starts on the machine marked in red and follows every open link."],
        ["🧱", "Tap a link to put a firewall on it. A firewall stops all traffic on that link."],
        ["🛡", "Tap a shared server (gold ring) to move it into the DMZ: both sides can still reach it, but nothing passes through it."],
        ["▶", "Keep every flow in the list working, then press Run attack to test your design."],
      ],
      controls: "Mouse or touch · Keyboard: ← → choose a link or server, Enter toggle, Space run the attack",
    };
  }

  levels() {
    return Object.entries(LEVELS).map(([level, L]) => [
      Number(level),
      L.name,
      `${L.firewalls} firewalls · ${L.dmz} DMZ slot${L.dmz > 1 ? "s" : ""} · ${L.timeSec} s${Number(level) === 3 ? " · flows checked only when you run" : ""}`,
    ]);
  }

  buildPlay(level) {
    this.round = createRound(level, this.params);
    this.liveFlows = level < 3; // Hard: no live hints
    this.focus = 0;
    this.running = false;
    this.header("⚡ Plant network", this.round.timeSec);
    this.status = this.text(20, 62, "", { size: 14 });
    this.button(W - 180, 58, 160, 34, "▶ Run attack", () => this.run(), { size: 15 });

    for (const z of ZONES) {
      this.layer.add(this.add.rectangle(z.x, MAP_TOP - 6, z.w, MAP_BOTTOM - MAP_TOP + 6, z.colour, 0.22).setOrigin(0));
      this.text(z.x + z.w / 2, MAP_TOP - 2, z.label, { size: 11, bold: true, color: "#94a3b8", origin: 0.5 });
    }

    this.pos = {};
    this.placeNodes();
    const pos = this.pos;
    this.lines = this.add.graphics();
    this.layer.add(this.lines);

    // Per link: an invisible rotated hit strip (tap = firewall), the 🧱 and an optional label.
    this.links = new Map();
    for (const l of this.round.map.links) {
      const hit = this.add.rectangle(0, 0, 12, 24, 0xffffff, 0.001).setInteractive({ useHandCursor: true });
      hit.on("pointerup", () => this.wall(l.id));
      hit.on("pointerover", () => this.setHover(l.id));
      hit.on("pointerout", () => this.hover === l.id && this.setHover(null));
      const brick = this.add.text(0, 0, "🧱", { fontSize: "18px" }).setOrigin(0.5).setVisible(false);
      const tag = l.label ? this.text(0, 0, l.label, { size: 10, color: "#fca5a5", origin: 0.5 }) : null;
      this.layer.add([hit, brick]);
      this.links.set(l.id, { link: l, hit, brick, tag });
    }
    this.layoutLinks();

    this.nodes = this.round.map.nodes.map((n) => {
      const p = pos[n.id];
      const ring = this.add.circle(p.x, p.y, NODE_R + 5).setStrokeStyle(n.dmzable ? 2 : 0, 0xfbbf24, 0.9);
      const dot = this.add.circle(p.x, p.y, NODE_R, COLOURS.panel).setStrokeStyle(2, COLOURS.line);
      const icon = this.add.text(p.x, p.y, n.icon, { fontSize: "17px" }).setOrigin(0.5);
      const label = this.add.text(p.x, p.y + NODE_R + 4, n.label, { fontFamily: "system-ui", fontSize: "11px", color: "#cbd5e1", align: "center", wordWrap: { width: 110 } }).setOrigin(0.5, 0);
      this.layer.add([ring, dot, icon, label]);
      if (n.dmzable) {
        dot.setInteractive({ useHandCursor: true });
        dot.on("pointerup", () => this.dmz(n.id));
        dot.on("pointerover", () => this.setHover(n.id));
        dot.on("pointerout", () => this.hover === n.id && this.setHover(null));
      }
      return { id: n.id, zone: n.zone, dmzable: n.dmzable, parts: [ring, dot, icon, label], ring, dot, icon, base: n.icon };
    });

    this.flowText = this.text(20, MAP_BOTTOM + 8, "", { size: 12, wrap: W - 40 });
    this.attacker = this.add.circle(pos[this.round.start].x, pos[this.round.start].y, 9, 0xef4444).setStrokeStyle(2, 0xfecaca).setVisible(false);
    this.layer.add(this.attacker);

    this.key("LEFT", () => this.cycle(-1));
    this.key("RIGHT", () => this.cycle(1));
    this.key("ENTER", () => this.toggleFocused());
    this.key("SPACE", () => this.run());
    this.draw();
  }

  /** Keyboard targets: every link, then every shared server. */
  targets() {
    return [...this.round.map.links.map((l) => l.id), ...this.round.map.nodes.filter((n) => n.dmzable).map((n) => n.id)];
  }

  focused() {
    const list = this.targets();
    return list[((this.focus % list.length) + list.length) % list.length];
  }

  cycle(d) {
    if (this.phase !== "play" || this.running) return;
    this.focus += d;
    this.keyboardUsed = true;
    this.sfx("tick");
    this.draw();
  }

  toggleFocused() {
    const id = this.focused();
    if (this.round.map.links.some((l) => l.id === id)) this.wall(id);
    else this.dmz(id);
  }

  setHover(id) {
    this.hover = id;
    this.draw();
  }

  wall(linkId) {
    if (this.phase !== "play" || this.running) return;
    const next = toggleFirewall(this.round, linkId);
    if (next === this.round) {
      this.sfx("bad");
      this.say("No firewalls left: take one off another link first.");
      return;
    }
    this.round = next;
    this.log(next.firewalls.includes(linkId) ? "firewall" : "unfirewall");
    this.sfx("click");
    this.draw();
  }

  dmz(nodeId) {
    if (this.phase !== "play" || this.running) return;
    const next = toggleDmz(this.round, nodeId);
    if (next === this.round) {
      this.sfx("bad");
      this.say("The DMZ is full: move a server back first.");
      return;
    }
    this.round = next;
    this.log(next.dmz.includes(nodeId) ? "dmz" : "undmz");
    this.sfx("click");
    // Slide the server into (or out of) the DMZ column; links follow.
    this.placeNodes();
    const node = this.nodes.find((n) => n.id === nodeId);
    const p = this.pos[nodeId];
    this.tweens.add({
      targets: node.parts,
      x: p.x,
      duration: 260,
      onUpdate: () => this.draw(),
      onComplete: () => {
        this.layoutLinks();
        this.draw();
      },
    });
    this.draw();
  }

  /** Node positions: shared servers sit in the DMZ column when moved there. */
  placeNodes() {
    for (const n of this.round.map.nodes) {
      const inDmz = this.round.dmz.includes(n.id);
      this.pos[n.id] = { x: inDmz && n.dmzX ? n.dmzX : n.x, y: n.y + 6 };
    }
  }

  /** Where a node is drawn right now (mid-slide included). */
  at(id) {
    const node = this.nodes?.find((n) => n.id === id);
    return node ? { x: node.dot.x, y: node.dot.y } : this.pos[id];
  }

  layoutLinks() {
    for (const { link, hit, brick, tag } of this.links.values()) {
      const a = this.pos[link.a];
      const b = this.pos[link.b];
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      hit.setPosition(mx, my).setSize(Math.max(12, Math.hypot(b.x - a.x, b.y - a.y) - NODE_R * 2), 24).setRotation(Math.atan2(b.y - a.y, b.x - a.x));
      hit.input.hitArea.setSize(hit.width, hit.height);
      brick.setPosition(mx, my);
      tag?.setPosition(mx, my + 10);
    }
  }

  say(line) {
    this.notice = line;
    this.noticeUntil = this.time.now + 2200;
    this.draw();
  }

  draw() {
    const g = this.lines;
    g.clear();
    const focus = this.keyboardUsed ? this.focused() : null;
    const reached = this.reached ?? new Set();
    for (const l of this.round.map.links) {
      const a = this.at(l.a);
      const b = this.at(l.b);
      const walled = this.round.firewalls.includes(l.id);
      let [colour, width, alpha] = [0x64748b, 3, 1];
      if (walled) [colour, alpha] = [0x92400e, 0.8];
      if (reached.has(l.a) && reached.has(l.b) && !walled) [colour, width] = [0xef4444, 4];
      if (l.id === this.hover || l.id === focus) [colour, width] = [0x22d3ee, 6];
      g.lineStyle(width, colour, alpha);
      g.lineBetween(a.x, a.y, b.x, b.y);
      this.links.get(l.id).brick.setVisible(walled);
    }
    for (const n of this.nodes) {
      const inDmz = this.round.dmz.includes(n.id);
      const isStart = n.id === this.round.start;
      const hit = reached.has(n.id) && !isStart;
      let fill = n.zone === "ot" ? 0x134e4a : COLOURS.panel;
      if (inDmz) fill = 0x78350f;
      if (hit) fill = n.zone === "ot" ? 0xb91c1c : 0x7f1d1d;
      if (isStart) fill = 0xb91c1c;
      n.dot.setFillStyle(fill);
      n.dot.setStrokeStyle(2, n.id === this.hover || n.id === focus ? 0x22d3ee : COLOURS.line);
      n.ring.setStrokeStyle(n.dmzable ? (inDmz ? 3 : 2) : 0, inDmz ? 0xf59e0b : 0xfbbf24, inDmz ? 1 : 0.6);
      n.icon.setText(isStart ? "🦠" : inDmz ? "🛡" : n.base);
    }

    const { firewalls, dmz } = this.round.budget;
    const notice = this.notice && this.time.now < this.noticeUntil ? ` · ${this.notice}` : "";
    this.status.setText(`🧱 firewalls ${this.round.firewalls.length}/${firewalls} · 🛡 DMZ ${this.round.dmz.length}/${dmz}${notice}`);

    const broken = new Set(this.liveFlows || this.resultShown ? brokenFlows(this.round).map((f) => f.label) : []);
    const mark = (f) => (this.liveFlows || this.resultShown ? (broken.has(f.label) ? "✗" : "✓") : "•");
    this.flowText.setText(`Keep working:  ${this.round.map.flows.map((f) => `${mark(f)} ${f.label}`).join("   ")}`);
  }

  tick() {
    if (this.notice && this.time.now >= this.noticeUntil) {
      this.notice = null;
      this.draw();
    }
  }

  /** Test the design: animate the attacker's route, then score it. */
  run() {
    if (this.phase !== "play" || this.running) return;
    this.running = true;
    this.log("run");
    const out = attack(this.round);
    const route = out.path ?? out.reached; // stopped: show how far it spread
    this.reached = new Set([this.round.start]);
    this.attacker.setVisible(true).setPosition(this.pos[this.round.start].x, this.pos[this.round.start].y);
    const hops = route.slice(1);
    hops.forEach((id, i) => {
      this.time.delayedCall(HOP_MS * (i + 1), () => {
        this.reached.add(id);
        this.tweens.add({ targets: this.attacker, x: this.pos[id].x, y: this.pos[id].y, duration: HOP_MS * 0.8 });
        const node = this.nodes.find((n) => n.id === id);
        this.sfx(node.zone === "ot" ? "alarm" : "tick");
        if (node.zone === "ot") shakeCamera(this.cameras.main, 250, 0.006);
        this.draw();
      });
    });
    this.time.delayedCall(HOP_MS * (hops.length + 1) + 500, () => this.end(out));
  }

  timeUp() {
    // Out of time: the attack runs on whatever is in place.
    this.run();
  }

  end(out = attack(this.round)) {
    if (this.phase !== "play") return;
    this.resultShown = true;
    this.draw();
    const score = scoreRound(this.round);
    const broken = brokenFlows(this.round);
    const lines = [];
    if (out.path) lines.push(`The attacker got from ${this.label(out.path[0])} to ${this.label(out.path[out.path.length - 1])}: ${out.path.map((id) => this.label(id)).join(" → ")}.`);
    else lines.push("The attacker was stopped before it reached any control system.");
    if (broken.length) lines.push(`But the plant broke: ${broken.map((f) => f.label.toLowerCase()).join("; ")}.`);
    else if (!out.path) lines.push("Every business flow still works.");
    this.finish(isWin(score), score, lines);
  }

  label(id) {
    return this.round.map.nodes.find((n) => n.id === id)?.label ?? id;
  }

  winTitle() {
    return "The plant is segmented";
  }

  loseTitle() {
    return this.round && attack(this.round).path ? "The attacker reached the control systems" : "The plant can't run like this";
  }
}
