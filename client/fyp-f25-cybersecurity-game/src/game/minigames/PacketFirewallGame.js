// ============================================================
// PacketFirewallGame.js — Packet Firewall mini-game (scenario #18).
// Fast arcade: packets race along a lane toward the firewall. Block
// the attack, allow the staff, by the rules on screen. A packet that
// reaches the gate undecided goes through. Instant feedback, streaks,
// alarm flashes when the attack gets in. Rules in packetFirewall.js.
// ============================================================

import MiniGameScene, { W, COLOURS } from "./MiniGameScene";
import { LEVELS, createRound, decide, isDone, scoreRound, isWin } from "./packetFirewall";
import { shakeCamera, pulse01 } from "../systems/motion";

const LANE_Y = 300;
const CARD_W = 150;
const CARD_H = 70;
const GATE_X = 590;
const START_X = CARD_W / 2 + 6; // cards appear inside the lane and fade in

export default class PacketFirewallGame extends MiniGameScene {
  constructor() {
    super("PacketFirewallGame");
  }

  title() {
    return "Packet Firewall";
  }

  intro() {
    return `Packets are racing toward the ${this.params.service ?? "server"}. Block the attack and let staff through: the rules stay on screen.`;
  }

  howTo() {
    return {
      steps: [
        ["📜", "Read the rules at the top. Anything they don't block is allowed."],
        ["📦", "Packets slide toward the firewall. The one in the yellow frame is yours to judge."],
        ["⛔", "Block it if it breaks a rule; Allow it otherwise. If it reaches the wall, it gets through."],
        ["⚡", "Speed and streaks score. Blocking your own staff is a mistake too."],
      ],
      controls: "Buttons (mouse or touch) · Keyboard: ← or A to Block, → or D to Allow",
    };
  }

  levels() {
    return Object.entries(LEVELS).map(([level, L]) => [Number(level), L.name, L.detail]);
  }

  buildPlay(level) {
    this.round = createRound(level, this.params);
    this.clock = 0;
    this.cards = new Map(); // packet id → card
    this.alarm = 0;
    this.header(`🧱 ${this.params.service ?? "Server"} firewall`, this.round.timeSec);

    // Rules panel.
    this.layer.add(this.add.rectangle(20, 64, W - 40, 30 + this.round.rules.list.length * 24, COLOURS.panel).setOrigin(0).setStrokeStyle(1, COLOURS.line));
    this.text(34, 70, "FIREWALL RULES", { size: 12, bold: true, color: COLOURS.muted });
    this.round.rules.list.forEach((r, i) => this.text(34, 90 + i * 24, `⛔ ${r.text}`, { size: 15 }));
    this.text(W - 34, 70, "Everything else: allow ✅", { size: 13, color: "#34d399", origin: 1 });

    // Lane, gate and server.
    this.flash = this.add.rectangle(0, 56, W, 504, COLOURS.bad, 0).setOrigin(0);
    this.layer.add(this.flash);
    this.layer.add(this.add.rectangle(0, LANE_Y - 50, GATE_X, 100, 0x0b1220).setOrigin(0).setStrokeStyle(1, COLOURS.line));
    this.layer.add(this.add.rectangle(GATE_X, LANE_Y - 70, 22, 140, 0xf97316).setOrigin(0));
    this.text(GATE_X + 11, LANE_Y - 92, "🧱", { size: 22, origin: 0.5 });
    this.text(GATE_X + 85, LANE_Y - 22, "🖥", { size: 40, origin: 0.5 });
    this.text(GATE_X + 85, LANE_Y + 26, this.params.service ?? "Server", { size: 13, color: COLOURS.muted, origin: 0.5 });
    this.frame = this.add.rectangle(0, LANE_Y, CARD_W + 8, CARD_H + 8).setStrokeStyle(3, 0xfacc15).setVisible(false);
    this.layer.add(this.frame);

    this.feedback = this.text(W / 2, LANE_Y + 64, "", { size: 18, bold: true, origin: 0.5 });
    this.stats = this.text(20, 528, "", { size: 14, color: COLOURS.muted });

    this.button(110, 420, 250, 70, "⛔ Block", () => this.judge("block"), { fill: COLOURS.bad, color: "#fff", size: 22 });
    this.button(400, 420, 250, 70, "✅ Allow", () => this.judge("allow"), { fill: COLOURS.good, color: "#022c22", size: 22 });
    for (const k of ["LEFT", "A"]) this.key(k, () => this.judge("block"));
    for (const k of ["RIGHT", "D"]) this.key(k, () => this.judge("allow"));
    this.drawStats();
  }

  /** A packet card: source, port, kind and user. */
  makeCard(p) {
    const c = this.add.container(START_X, LANE_Y);
    const bg = this.add.rectangle(0, 0, CARD_W, CARD_H, 0xe2e8f0).setStrokeStyle(2, 0x94a3b8);
    const font = { fontFamily: "monospace", color: "#0f172a" };
    const a = this.add.text(-CARD_W / 2 + 8, -CARD_H / 2 + 6, p.src, { ...font, fontSize: "14px", fontStyle: "bold" });
    const b = this.add.text(-CARD_W / 2 + 8, -4, `${p.kind} :${p.port}`, { ...font, fontSize: "13px" });
    const u = this.add.text(-CARD_W / 2 + 8, 14, `user ${p.user}`, { ...font, fontSize: "12px", color: "#334155" });
    c.add([bg, a, b, u]);
    c.bg = bg;
    c.setAlpha(0);
    this.tweens.add({ targets: c, alpha: 1, duration: 250 });
    this.layer.add(c);
    return c;
  }

  /** The undecided packet closest to the gate. */
  target() {
    let best = null;
    for (const [id, card] of this.cards) {
      if (this.round.decided[id] || card.gone) continue;
      if (!best || card.x > best.card.x) best = { id, card };
    }
    return best;
  }

  judge(action, auto = false) {
    if (this.phase !== "play") return;
    const t = this.target();
    if (!t) return;
    const packet = this.round.packets.find((p) => p.id === t.id);
    const out = decide(this.round, t.id, action);
    if (out.correct === null) return;
    this.round = out.round;
    this.log(`${action}-${out.correct ? "ok" : "miss"}`);
    const card = t.card;
    card.gone = true;
    card.bg.setFillStyle(action === "block" ? 0xfecaca : 0xbbf7d0);
    if (out.correct) {
      this.sfx("good");
      this.say(this.round.streak >= 5 ? `🔥 Streak ${this.round.streak}!` : action === "block" ? "Blocked ✔" : "Allowed ✔", "#34d399");
    } else {
      this.sfx(packet.bad ? "alarm" : "bad");
      this.say(packet.bad ? (auto ? "⚠ It reached the server!" : "⚠ That was the attack!") : "✋ That was staff!", "#f87171");
      this.alarm = 0.5;
      shakeCamera(this.cameras.main, 120, 0.004);
    }
    // Blocked packets drop out of the lane; allowed ones slide through the gate.
    this.tweens.add({
      targets: card,
      ...(action === "block" ? { y: LANE_Y + 120, alpha: 0 } : { x: GATE_X + 120, alpha: 0 }),
      duration: 350,
      onComplete: () => card.destroy(),
    });
    this.drawStats();
    if (isDone(this.round)) this.time.delayedCall(450, () => this.end());
  }

  say(text, color) {
    this.feedback.setText(text).setColor(color).setAlpha(1);
    this.tweens.killTweensOf(this.feedback);
    this.tweens.add({ targets: this.feedback, alpha: 0, delay: 500, duration: 400 });
  }

  drawStats() {
    const done = Object.keys(this.round.decided).length;
    this.stats.setText(`Packets ${done}/${this.round.packets.length} · right ${this.round.right} · wrong ${this.round.wrong} · streak ${this.round.streak}`);
  }

  tick(dt) {
    this.clock += dt;
    for (const p of this.round.packets) {
      if (this.round.decided[p.id] || this.clock < p.at) continue;
      let card = this.cards.get(p.id);
      if (!card) {
        card = this.makeCard(p);
        this.cards.set(p.id, card);
      }
      if (!card.gone) card.x = START_X + (this.clock - p.at) * this.round.speed;
    }
    const t = this.target();
    this.frame.setVisible(Boolean(t));
    if (t) this.frame.setPosition(t.card.x, LANE_Y);
    // A packet at the wall is through: that's an "allow".
    if (t && t.card.x + CARD_W / 2 >= GATE_X) this.judge("allow", true);
    this.alarm = Math.max(0, this.alarm - dt);
    this.flash.setFillStyle(COLOURS.bad, this.alarm > 0 ? 0.12 + 0.2 * pulse01(this.clock, 2 * Math.PI) : 0);
  }

  timeUp() {
    // Anything still on the lane gets through.
    for (const p of this.round.packets) if (!this.round.decided[p.id]) this.round = decide(this.round, p.id, "allow").round;
    this.end();
  }

  end() {
    if (this.phase !== "play") return;
    const score = scoreRound(this.round);
    const total = this.round.packets.length;
    this.finish(isWin(this.round), score, [
      `${this.round.right} of ${total} packets judged right · best streak ${this.round.best}.`,
      isWin(this.round) ? "The attack was held off and staff kept working." : "Too much got through, or too many staff were blocked.",
    ]);
  }

  winTitle() {
    return "Attack held off";
  }

  loseTitle() {
    return "The firewall was overrun";
  }
}
