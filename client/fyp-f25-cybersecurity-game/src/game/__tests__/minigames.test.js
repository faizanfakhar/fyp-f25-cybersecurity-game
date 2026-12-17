import { describe, it, expect } from "vitest";
import * as router from "../minigames/routerSetup";
import * as forge from "../minigames/passwordForge";

describe("Router Setup rules", () => {
  const secureAll = (round) =>
    round.settings.reduce((r, s) => (r.values[s.id] === s.secure ? r : router.choose(r, s.id, s.secure)), round);

  it("levels add settings and cut time", () => {
    const [a, b, c] = [1, 2, 3].map((l) => router.createRound(l));
    expect([a.settings.length, b.settings.length, c.settings.length]).toEqual([4, 6, 8]);
    expect(a.timeSec).toBeGreaterThan(c.timeSec);
    expect(c.settings.some((s) => s.decoy)).toBe(true);
  });

  it("fills the device name", () => {
    expect(router.createRound(1, { device: "Phone-Bilal" }).settings.map((s) => s.label)).toContain("Device: Phone-Bilal");
  });

  it("a perfect fast run scores near 1000, a slow clean one still passes", () => {
    const r = secureAll(router.createRound(2));
    expect(router.isSecured(r)).toBe(true);
    expect(r.mistakes).toBe(0);
    expect(router.scoreRound(r, 90)).toBe(1000);
    expect(router.scoreRound(r, 1)).toBeGreaterThanOrEqual(600);
  });

  it("insecure picks are mistakes; touching a decoy is one too", () => {
    let r = router.createRound(3);
    r = router.choose(r, "encryption", "open");
    r = router.choose(r, "firewall", "off");
    expect(r.mistakes).toBe(2);
    r = secureAll(r);
    expect(router.scoreRound(r, 0.0001)).toBeLessThan(router.scoreRound(secureAll(router.createRound(3)), 0.0001));
  });

  it("running out of time never passes", () => {
    const r = secureAll(router.createRound(1));
    expect(router.scoreRound(r, 0)).toBeLessThan(600);
    expect(router.scoreRound(router.createRound(1), 0)).toBe(0);
  });

  it("ignores unknown settings and options", () => {
    const r = router.createRound(1);
    expect(router.choose(r, "nope", "x")).toBe(r);
    expect(router.choose(r, "wps", "maybe")).toBe(r);
  });
});

describe("Password Forge estimate", () => {
  it("common, leet and profile passwords are cracked instantly", () => {
    for (const pw of ["password123", "P@ssw0rd", "Pakistan123", "Ayesha1999", "mano!", "qwerty"]) {
      expect(forge.crackSeconds(pw), pw).toBe(0);
      expect(forge.formatDuration(forge.crackSeconds(pw))).toBe("instantly");
    }
  });

  it("length beats symbols", () => {
    const short = forge.crackSeconds("Tq7#kz");
    const passphrase = forge.crackSeconds("violet tractor monsoon pillow");
    expect(passphrase).toBeGreaterThan(short * 1e6);
  });

  it("sequences, repeats and years count for little", () => {
    expect(forge.estimateBits("abcdefgh")).toBeLessThan(forge.estimateBits("hqzmtrwa") / 3);
    expect(forge.estimateBits("aaaaaaaaaaaa")).toBeLessThan(10);
    expect(forge.estimateBits("kite2024")).toBeLessThan(forge.estimateBits("kitehgfr"));
  });

  it("formats durations", () => {
    expect(forge.formatDuration(0.5)).toBe("instantly");
    expect(forge.formatDuration(90)).toBe("1 minute");
    expect(forge.formatDuration(3 * 3600)).toBe("3 hours");
    expect(forge.formatDuration(5 * 365.25 * 86400)).toBe("5 years");
    expect(forge.formatDuration(1e30)).toBe("millions of years");
  });

  it("tryForge rejects weak and reused passwords by level", () => {
    const strong = "violet tractor monsoon pillow";
    expect(forge.tryForge("Ayesha2024!", [], 1).reason).toBe("profile");
    expect(forge.tryForge("Tq7#kz", [], 2).reason).toBe("weak");
    expect(forge.tryForge(strong, [strong], 2).reason).toBe("reused");
    expect(forge.tryForge(strong, [], 3).ok).toBe(true);
    expect(forge.tryForge("Tq7#kzW9", [], 1).reason).toBe("weak"); // ~4 days
    expect(forge.tryForge("Tq7#kzW9pL", [], 1).ok).toBe(true); // ~100 years
  });

  it("scores: win ≥ 600, fewer rejects and more time score higher, lose < 600", () => {
    const base = { forged: 2, accounts: 2, timeSec: 90 };
    expect(forge.scoreRound({ ...base, rejects: 0, timeLeftSec: 90 })).toBe(1000);
    expect(forge.scoreRound({ ...base, rejects: 10, timeLeftSec: 1 })).toBeGreaterThanOrEqual(600);
    expect(forge.scoreRound({ ...base, rejects: 3, timeLeftSec: 40 })).toBeLessThan(forge.scoreRound({ ...base, rejects: 0, timeLeftSec: 40 }));
    expect(forge.scoreRound({ ...base, forged: 1, rejects: 0, timeLeftSec: 0 })).toBe(250);
  });
});

// ── Phase 5: Red-Flag Hunt and Ransomware Recovery ────────────
import * as hunt from "../minigames/redFlagHunt";
import * as rr from "../minigames/ransomwareRecovery";

describe("Red-Flag Hunt rules", () => {
  const spec = { kind: "email", header: { app: "Mail" }, segments: [{ id: "from", text: "From: x" }, { id: "body", text: "Hello" }, { id: "link", text: "http://x" }] };

  it("starts with nothing marked and the level's timer", () => {
    const r = hunt.createRound(spec, 3);
    expect(r.marked).toEqual([]);
    expect(r.timeSec).toBe(hunt.LEVELS[3].timeSec);
    expect(r.segments.map((g) => g.id)).toEqual(["from", "body", "link"]);
  });

  it("toggles marks and ignores unknown ids", () => {
    let r = hunt.createRound(spec);
    r = hunt.toggleMark(r, "from");
    r = hunt.toggleMark(r, "link");
    r = hunt.toggleMark(r, "nope");
    expect(hunt.resultExtra(r)).toEqual({ picks: ["from", "link"] });
    r = hunt.toggleMark(r, "from");
    expect(r.marked).toEqual(["link"]);
  });

  it("never carries an answer key", () => {
    const r = hunt.createRound({ ...spec, segments: spec.segments.map((g) => ({ ...g, flag: true, why: "x" })) });
    expect(JSON.stringify(r)).not.toMatch(/flag|why/);
  });

  it("shrinks the font for long messages", () => {
    const short = hunt.fitFontSize([{ text: "a" }]);
    const long = hunt.fitFontSize(Array.from({ length: 14 }, () => ({ text: "x".repeat(160) })));
    expect(short).toBe(16);
    expect(long).toBeLessThan(short);
  });
});

describe("Ransomware Recovery rules", () => {
  const seeded = (seed = 7) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  it("has one patient zero with the earliest locked time and one clean recent backup", () => {
    for (const level of [1, 2, 3]) {
      const r = rr.createRound(level, seeded(level));
      expect(r.machines).toHaveLength(rr.LEVELS[level].machines);
      expect(r.backups).toHaveLength(rr.LEVELS[level].backups);
      const locked = r.machines.filter((m) => m.firstLocked).sort((a, b) => a.firstLocked.localeCompare(b.firstLocked));
      expect(locked[0].id).toBe(r.zeroId);
      expect(locked[1].firstLocked > locked[0].firstLocked).toBe(true);
      expect(r.backups.filter((b) => b.ok)).toHaveLength(1);
    }
  });

  const solve = (r) => {
    r = rr.choose(r, "unplug");
    r = rr.choose(r, r.zeroId);
    return rr.choose(r, "b-good");
  };

  it("a clean run scores 900 plus the time bonus", () => {
    const r = solve(rr.createRound(2, seeded()));
    expect(rr.isDone(r)).toBe(true);
    expect(rr.scoreRound(r, r.timeSec)).toBe(1000);
    expect(rr.scoreRound(r, 0)).toBe(900);
  });

  it("wrong picks cost 100 each on their step and keep you on it", () => {
    let r = rr.createRound(2, seeded());
    r = rr.choose(r, "pay");
    expect(r.step).toBe(0);
    expect(r.feedback.ok).toBe(false);
    r = rr.choose(r, "restart");
    r = solve(r);
    expect(rr.scoreRound(r, 0)).toBe(700);
  });

  it("an unfinished run scores only finished steps, with no time bonus", () => {
    let r = rr.createRound(1, seeded());
    r = rr.choose(r, "unplug");
    expect(rr.scoreRound(r, r.timeSec)).toBe(300);
  });

  it("formats clock times", () => {
    expect(rr.clock(5)).toBe("09:05");
    expect(rr.clock(75)).toBe("10:15");
  });
});

describe("reported mini-game duration", async () => {
  const { reportedDuration } = await import("../minigames/resultTiming");
  it("always covers the last event (the final win/lose is logged after the clock is read)", () => {
    expect(reportedDuration(12345, [{ t: 100 }, { t: 12346 }], 1000)).toBe(12346);
    expect(reportedDuration(12345.4, [{ t: 12000 }], 1000)).toBe(12345);
    expect(reportedDuration(200, [], 1000)).toBe(1000);
  });
});
