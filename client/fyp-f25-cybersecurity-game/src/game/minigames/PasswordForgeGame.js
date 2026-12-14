// ============================================================
// PasswordForgeGame.js — Password Forge mini-game (scenario #4).
// Forge a strong, different password for each new account before
// the timer ends. A crack-time estimate updates as you type
// (passwordForge.js documents how it is worked out).
//
// Privacy: the typed text exists only in a DOM <input> over the
// canvas and, for the reuse check, in memory until the round ends.
// It is never stored, logged or sent: the result carries only the
// score, duration and event types ("forge", "reject-weak", …).
// ============================================================

import MiniGameScene, { W, COLOURS } from "./MiniGameScene";
import { LEVELS, PROFILE, crackSeconds, formatDuration, band, tryForge, scoreRound } from "./passwordForge";

const BAND_COLOURS = [COLOURS.bad, 0xf97316, COLOURS.warn, 0x84cc16, COLOURS.good];
const BAND_WORDS = ["Very weak", "Weak", "Fair", "Strong", "Very strong"];
const REASONS = {
  empty: "Type a password first.",
  common: "That is on every attacker's list of common passwords.",
  profile: "It uses something from your profile: easy to guess for anyone who knows you.",
  reused: "You already used that one. Every account needs its own password.",
  weak: "Too quick to crack. Make it longer: random words work well.",
};
const INPUT_Y = 250;

const crackPhrase = (seconds) => {
  const d = formatDuration(seconds);
  if (d === "instantly") return "cracked instantly";
  return /^\d/.test(d) ? `cracked in about ${d}` : `would take ${d} to crack`;
};

export default class PasswordForgeGame extends MiniGameScene {
  constructor() {
    super("PasswordForgeGame");
  }

  title() {
    return "Password Forge";
  }

  intro() {
    return "Forge a password for each new account. The meter shows how long an attacker with a leaked password database would need to crack it. Nothing you type leaves your computer.";
  }

  levels() {
    return Object.entries(LEVELS).map(([level, L]) => [
      Number(level),
      L.name,
      `${L.accounts} accounts · ${L.timeSec} s · at least ${L.minYears.toLocaleString("en-US")} year${L.minYears === 1 ? "" : "s"} to crack`,
    ]);
  }

  winTitle() {
    return "All accounts protected";
  }

  loseTitle() {
    return "Time's up";
  }

  buildPlay(level) {
    const L = LEVELS[level];
    this.cfg = L;
    this.accounts = [
      `${this.params.bank ?? "SecureBank"} online banking`,
      `${this.params.mail ?? "PakMail"} email`,
      "ChatterBox social",
    ].slice(0, L.accounts);
    this.current = 0;
    this.rejects = 0;
    this.used = []; // in memory only, cleared in onFinish()

    this.header("🔑 Password Forge", L.timeSec);
    this.text(20, 66, `About you (attackers can find this): ${PROFILE.name} · cat ${PROFILE.pet} · born ${PROFILE.year} · ${PROFILE.city}`, {
      size: 14,
      color: COLOURS.muted,
    });
    this.accountTexts = this.accounts.map((name, i) => this.text(20 + i * 245, 100, "", { size: 14, bold: true, wrap: 235 }));
    this.prompt = this.text(20, 160, "", { size: 20, bold: true });
    this.text(20, 196, `Needs at least ${L.minYears.toLocaleString("en-US")} year${L.minYears === 1 ? "" : "s"} to crack. Tip: four or more random words beat one clever word.`, {
      size: 14,
      color: COLOURS.muted,
      wrap: W - 40,
    });

    // The input box is drawn by the DOM element; this is its frame.
    this.layer.add(this.add.rectangle(20, INPUT_Y, 560, 48, COLOURS.panel).setOrigin(0).setStrokeStyle(2, COLOURS.accent));
    this.showBtn = this.button(590, INPUT_Y, 150, 48, "👁 Show", () => this.toggleShow(), { fill: COLOURS.line, color: "#e2e8f0" });

    this.meterBg = this.add.rectangle(20, 318, W - 40, 14, COLOURS.line).setOrigin(0);
    this.meter = this.add.rectangle(20, 318, 0, 14, COLOURS.bad).setOrigin(0);
    this.layer.add([this.meterBg, this.meter]);
    this.crackText = this.text(20, 342, "", { size: 18, bold: true });
    this.feedback = this.text(20, 384, "", { size: 15, color: "#f87171", wrap: W - 40 });
    this.button(W / 2 - 140, 470, 280, 56, "Forge password", () => this.forge());

    this.makeInput();
    this.showAccount();
  }

  // ── DOM input ───────────────────────────────────────────────
  makeInput() {
    const el = document.createElement("input");
    el.type = "password";
    el.autocomplete = "new-password";
    el.spellcheck = false;
    el.setAttribute("autocapitalize", "off");
    el.setAttribute("aria-label", "New password");
    el.setAttribute("data-lpignore", "true"); // keep password managers from saving it
    Object.assign(el.style, {
      position: "fixed",
      zIndex: 60,
      background: "transparent",
      border: "none",
      outline: "none",
      color: "#f8fafc",
      fontFamily: "ui-monospace, Menlo, monospace",
    });
    // Keys typed here must not move the player or open the phone.
    const stop = (e) => {
      e.stopPropagation();
      if (e.type === "keydown" && e.key === "Enter") this.forge();
    };
    el.addEventListener("keydown", stop);
    el.addEventListener("keyup", stop);
    el.addEventListener("input", () => {
      this.feedback?.setText("");
      this.measure();
    });
    document.body.appendChild(el);
    this.input = el;
    this.layoutDom = () => {
      if (!this.input) return;
      const p = this.toScreen(32, INPUT_Y + 4);
      Object.assign(this.input.style, {
        left: `${p.x}px`,
        top: `${p.y}px`,
        width: `${536 * p.k}px`,
        height: `${40 * p.k}px`,
        fontSize: `${Math.max(14, 20 * p.k)}px`,
      });
    };
    this.layoutDom();
    setTimeout(() => this.input?.focus(), 50);
  }

  toggleShow() {
    if (!this.input) return;
    this.input.type = this.input.type === "password" ? "text" : "password";
    this.showBtn.label.setText(this.input.type === "password" ? "👁 Show" : "🙈 Hide");
    this.input.focus();
  }

  // ── Round ───────────────────────────────────────────────────
  showAccount() {
    this.accounts.forEach((name, i) => {
      const done = i < this.current;
      this.accountTexts[i].setText(`${done ? "✅" : i === this.current ? "▶" : "○"} ${name}`);
      this.accountTexts[i].setColor(done ? "#34d399" : i === this.current ? "#e2e8f0" : "#64748b");
    });
    this.prompt.setText(`Password for ${this.accounts[this.current]}`);
    if (this.input) this.input.value = "";
    this.measure();
  }

  measure() {
    const pw = this.input?.value ?? "";
    const seconds = crackSeconds(pw);
    const b = pw ? band(seconds, this.cfg.minYears) : 0;
    this.meter.setSize(pw ? ((W - 40) * (b + 1)) / 5 : 0, 14);
    this.meter.setFillStyle(BAND_COLOURS[b]);
    this.crackText.setText(pw ? `${BAND_WORDS[b]} · ${crackPhrase(seconds)}` : "Start typing…");
    this.crackText.setColor(pw ? `#${BAND_COLOURS[b].toString(16).padStart(6, "0")}` : COLOURS.muted);
  }

  forge() {
    if (this.phase !== "play" || !this.input) return;
    const pw = this.input.value;
    const verdict = tryForge(pw, this.used, this.level);
    if (!verdict.ok) {
      this.rejects += 1;
      this.log(`reject-${verdict.reason}`);
      this.feedback.setColor("#f87171");
      this.feedback.setText(`✗ ${REASONS[verdict.reason]}`);
      this.input.focus();
      return;
    }
    this.used.push(pw);
    this.log("forge");
    this.current += 1;
    this.feedback.setColor("#34d399");
    this.feedback.setText("✓ Forged. Next account: a different password.");
    if (this.current >= this.accounts.length) {
      this.finish(true, this.score_(), [
        `${this.rejects} rejected attempt${this.rejects === 1 ? "" : "s"} · ${Math.ceil(this.timeLeft)} s to spare`,
        "Long, random and different for every account: that is what attackers can't guess.",
        "A password manager can make and remember these for you.",
      ]);
      return;
    }
    this.showAccount();
    this.input.focus();
  }

  score_() {
    return scoreRound({
      forged: this.current,
      accounts: this.accounts.length,
      rejects: this.rejects,
      timeLeftSec: this.timeLeft,
      timeSec: this.cfg.timeSec,
    });
  }

  timeUp() {
    this.finish(false, scoreRound({ forged: this.current, accounts: this.accounts.length, rejects: this.rejects, timeLeftSec: 0, timeSec: this.cfg.timeSec }), [
      `${this.current} of ${this.accounts.length} accounts got a strong password.`,
      "Random words are quick to type and slow to crack.",
    ]);
  }

  /** Forget everything typed: remove the input and the reuse list. */
  onFinish() {
    if (this.input) {
      this.input.value = "";
      this.input.remove();
      this.input = null;
    }
    this.used = [];
    this.layoutDom = null;
  }
}
