import { describe, it, expect } from "vitest";
import * as logs from "../minigames/logDetective";
import * as fw from "../minigames/packetFirewall";
import * as iso from "../minigames/networkIsolator";
import * as patch from "../minigames/patchRush";
import { seededRng, shuffle } from "../minigames/rng";

describe("seeded rng", () => {
  it("repeats for the same seed and shuffles without losing items", () => {
    const a = seededRng(7);
    const b = seededRng(7);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    expect(shuffle([1, 2, 3, 4, 5], seededRng(3)).sort()).toEqual([1, 2, 3, 4, 5]);
  });
});

describe("Log Detective rules", () => {
  const hunt = {
    kind: "logs",
    header: { app: "SIEM" },
    segments: [
      { id: "b", text: "11:02:47|warning|185.220.101.42|s.admin|3 failed logins" },
      { id: "a", text: "09:14:22|info|10.0.5.24|j.ahmad|DNS lookup" },
      { id: "c", text: "11:03:10|critical|185.220.101.42|s.admin|Login succeeded" },
      { id: "d", text: "8:00|info|10.0.5.12|backup|Backup ok | 0 errors" },
    ],
  };

  it("parses lines and sorts them by time", () => {
    const r = logs.createRound(hunt, 2);
    expect(r.rows.map((x) => x.id)).toEqual(["d", "a", "b", "c"]);
    expect(r.rows[2]).toMatchObject({ level: "warning", source: "185.220.101.42", user: "s.admin", event: "3 failed logins" });
    expect(r.rows[0].event).toBe("Backup ok | 0 errors"); // a "|" inside the event survives
  });

  it("never carries an answer key, even if one is sent", () => {
    const leaky = { ...hunt, segments: hunt.segments.map((g) => ({ ...g, flag: true, why: "x" })) };
    expect(JSON.stringify(logs.createRound(leaky))).not.toMatch(/flag|why/);
  });

  it("marks, unmarks and reports picks; ignores unknown lines", () => {
    let r = logs.createRound(hunt);
    r = logs.toggleMark(r, "b");
    r = logs.toggleMark(r, "c");
    r = logs.toggleMark(r, "b");
    expect(logs.toggleMark(r, "zzz")).toBe(r);
    expect(logs.resultExtra(r)).toEqual({ picks: ["c"] });
  });

  it("pivots on a source or user to highlight its chain; the same pivot clears", () => {
    let r = logs.setPivot(logs.createRound(hunt), "source", "185.220.101.42");
    expect(logs.pivotIds(r)).toEqual(["b", "c"]);
    r = logs.setPivot(r, "user", "j.ahmad");
    expect(logs.pivotIds(r)).toEqual(["a"]);
    r = logs.setPivot(r, "user", "j.ahmad");
    expect(logs.pivotIds(r)).toEqual([]);
    expect(logs.setPivot(r, "event", "x")).toBe(r);
  });

  it("Hard hides the severity column and has less time", () => {
    expect(logs.createRound(hunt, 3).showLevel).toBe(false);
    expect(logs.createRound(hunt, 1).timeSec).toBeGreaterThan(logs.createRound(hunt, 3).timeSec);
  });
});

describe("Packet Firewall rules", () => {
  const params = { attacker: "45.83.12", port: "443" };

  it("levels add rules, packets and speed", () => {
    const [a, b, c] = [1, 2, 3].map((l) => fw.createRound(l, params, 42));
    expect([a.rules.list.length, b.rules.list.length, c.rules.list.length]).toEqual([1, 2, 3]);
    expect(a.packets.length).toBeLessThan(c.packets.length);
    expect(a.speed).toBeLessThan(c.speed);
    expect(c.rules.list[0].text).toContain("45.83.12.x");
  });

  it("every bad packet breaks an active rule and about half are bad", () => {
    for (const level of [1, 2, 3]) {
      const r = fw.createRound(level, params, level * 11);
      for (const p of r.packets) expect(p.bad).toBe(fw.shouldBlock(p, r.rules));
      const bad = r.packets.filter((p) => p.bad).length;
      expect(bad / r.packets.length).toBeGreaterThan(0.35);
      expect(bad / r.packets.length).toBeLessThan(0.65);
    }
  });

  it("an admin logging in from inside the office is allowed; from outside it is blocked", () => {
    const rules = fw.rulesFor(2, params);
    expect(fw.shouldBlock({ src: "10.0.4.9", kind: "LOGIN", user: "s.admin", port: 443 }, rules)).toBe(false);
    expect(fw.shouldBlock({ src: "91.2.3.4", kind: "LOGIN", user: "s.admin", port: 443 }, rules)).toBe(true);
    expect(fw.shouldBlock({ src: "45.83.12.7", kind: "WEB", user: "m.ali", port: 443 }, rules)).toBe(true);
  });

  it("judges each packet once, tracks streaks, and a perfect run scores 1000", () => {
    let r = fw.createRound(2, params, 5);
    for (const p of r.packets) ({ round: r } = fw.decide(r, p.id, p.bad ? "block" : "allow"));
    expect(fw.isDone(r)).toBe(true);
    expect(r.wrong).toBe(0);
    expect(fw.scoreRound(r)).toBe(1000);
    expect(fw.isWin(r)).toBe(true);
    expect(fw.decide(r, r.packets[0].id, "block").correct).toBeNull();
  });

  it("letting everything through loses; a win always meets the 600 pass mark", () => {
    let r = fw.createRound(3, params, 9);
    for (const p of r.packets) ({ round: r } = fw.decide(r, p.id, "allow"));
    expect(fw.isWin(r)).toBe(false);
    expect(fw.scoreRound(r)).toBeLessThan(600);
    // Two thirds right, mistakes spread out: a win, at 600+.
    let w = fw.createRound(2, params, 3);
    w.packets.forEach((p, i) => ({ round: w } = fw.decide(w, p.id, (i % 3 === 2) === p.bad ? "allow" : "block")));
    expect(fw.isWin(w)).toBe(fw.scoreRound(w) >= 600);
  });
});

describe("Network Isolator rules", () => {
  /** Play a list of turns; each turn is the links cut before the spread. */
  const play = (round, turns) => {
    let r = round;
    for (const cuts of turns) {
      for (const id of cuts) r = iso.cutLink(r, id);
      r = iso.spread(r);
    }
    return r;
  };

  it("the infection spreads one hop per turn along links still standing", () => {
    let r = iso.createRound(2, { start: "reception" });
    r = iso.spread(r);
    expect(r.infected.sort()).toEqual(["front", "guest", "lab", "reception"]);
    expect(r.turn).toBe(2);
    expect(r.cutsLeft).toBe(2);
  });

  it("cuts are limited per turn and a cut link stops the spread", () => {
    let r = iso.createRound(2, { start: "admin" });
    r = iso.cutLink(r, "admin-back");
    r = iso.cutLink(r, "admin-lab");
    expect(iso.cutLink(r, "admin-guest")).toBe(r); // only 2 cuts a turn on Normal
    r = iso.spread(r);
    expect(r.infected).not.toContain("back");
    expect(r.infected).toContain("guest");
  });

  it("every starting PC can be contained with all critical systems safe on Normal and Hard", () => {
    // Found with a brute-force search over every cut (see docs/sprint-8.md).
    const solutions = {
      2: {
        reception: [["reception-guest", "reception-lab"], ["lab-front", "front-core"]],
        lab: [["lab-back", "admin-lab"], ["reception-guest", "front-core"]],
        admin: [["admin-back", "admin-lab"], ["reception-guest", "guest-ward"]],
      },
      3: {
        reception: [["guest-ward", "front-core"], ["back-core", "back-backup"]],
        lab: [["front-core", "back-core"], ["guest-ward", "backup-server"]],
        admin: [["guest-ward", "back-core"], ["front-core", "backup-server"]],
      },
    };
    for (const level of [2, 3]) {
      for (const [start, turns] of Object.entries(solutions[level])) {
        const r = play(iso.createRound(level, { start }), turns);
        expect(r.over, `${start} L${level}`).toBe(true);
        expect(iso.isWin(r), start).toBe(true);
        expect(iso.scoreRound(r)).toBeGreaterThanOrEqual(600);
      }
    }
  });

  it("doing nothing loses every critical system and scores below the pass mark", () => {
    const r = iso.runOut(iso.createRound(2, { start: "lab" }));
    expect(r.over).toBe(true);
    expect(iso.savedCounts(r).critical).toBe(0);
    expect(iso.isWin(r)).toBe(false);
    expect(iso.scoreRound(r)).toBeLessThan(600);
  });

  it("losing one critical system is never a pass, even with everything else saved", () => {
    const r = { ...iso.createRound(2), infected: ["pharmacy"], over: true };
    expect(iso.scoreRound(r)).toBeLessThan(600);
  });

  it("an unknown start falls back to reception; Easy gives three cuts; Hard starts a hop ahead", () => {
    expect(iso.createRound(1, { start: "server" }).infected).toEqual(["reception"]);
    expect(iso.createRound(1).cutsLeft).toBe(3);
    const hard = iso.createRound(3, { start: "admin" });
    expect(hard.infected.sort()).toEqual(["admin", "back", "guest", "lab"]);
    expect(hard.turn).toBe(1);
  });
});

describe("Patch Rush rules", () => {
  const match = {
    flaws: [{ id: "f1", device: "Pump", text: "Old firmware" }, { id: "f2", device: "Pump", text: "Default password" }],
    fixes: [{ id: "x1", text: "Update" }, { id: "x2", text: "New password" }, { id: "x3", text: "Unplug it" }],
  };

  it("shuffles fixes, keeps every card, and carries no answer key", () => {
    const r = patch.createRound({ ...match, flaws: match.flaws.map((f) => ({ ...f, fix: "x1", why: "y" })) }, 2, 1);
    expect(r.fixes.map((f) => f.id).sort()).toEqual(["x1", "x2", "x3"]);
    expect(JSON.stringify(r)).not.toMatch(/"fix"|why/);
  });

  it("a fix sits on one flaw: moving it frees the old slot; a taken slot is replaced", () => {
    let r = patch.createRound(match, 2, 1);
    r = patch.place(r, "f1", "x1");
    r = patch.place(r, "f2", "x1");
    expect(r.placed).toEqual({ f2: "x1" });
    r = patch.place(r, "f2", "x2");
    expect(r.placed).toEqual({ f2: "x2" });
    expect(patch.flawOf(r, "x1")).toBeNull();
    r = patch.place(r, "f1", "x3");
    expect(patch.allPlaced(r)).toBe(true);
    expect(patch.resultExtra(r).pairs).toEqual([{ flaw: "f2", fix: "x2" }, { flaw: "f1", fix: "x3" }]);
    expect(patch.unplace(r, "f1").placed).toEqual({ f2: "x2" });
  });

  it("on Hard every drop is final", () => {
    let r = patch.createRound(match, 3, 1);
    r = patch.place(r, "f1", "x1");
    expect(patch.place(r, "f1", "x2")).toBe(r);
    expect(patch.place(r, "f2", "x1")).toBe(r);
    expect(patch.unplace(r, "f1")).toBe(r);
  });

  it("ignores unknown flaws and fixes", () => {
    const r = patch.createRound(match, 2, 1);
    expect(patch.place(r, "nope", "x1")).toBe(r);
    expect(patch.place(r, "f1", "nope")).toBe(r);
  });
});

describe("mini-game frame helpers", () => {
  it("remembers which how-to cards were seen and counts down the button", async () => {
    const howTo = await import("../minigames/howTo");
    expect(howTo.hasSeenHowTo("patch-rush")).toBe(false);
    howTo.markHowToSeen("patch-rush");
    expect(howTo.hasSeenHowTo("patch-rush")).toBe(true);
    expect(howTo.hasSeenHowTo("log-detective")).toBe(false);
    expect(howTo.HOWTO_SEC).toBeGreaterThanOrEqual(10);
    expect(howTo.HOWTO_SEC).toBeLessThanOrEqual(20);
    expect(howTo.howToLabel(14.2)).toBe("Got it (15)");
    expect(howTo.howToLabel(0)).toBe("Got it");
  });

  it("maps key names to KeyboardEvent codes", async () => {
    const { keyCodes } = await import("../minigames/keys");
    expect(keyCodes("LEFT")).toEqual(["ArrowLeft"]);
    expect(keyCodes("SPACE")).toEqual(["Space"]);
    expect(keyCodes("a")).toEqual(["KeyA"]);
    expect(keyCodes("3")).toEqual(["Digit3", "Numpad3"]);
  });

  it("sound effects are defined and silent without Web Audio", async () => {
    const { SOUNDS, playSfx } = await import("../minigames/sfx");
    for (const name of ["click", "good", "bad", "win", "lose", "alarm"]) expect(SOUNDS[name].notes.length).toBeGreaterThan(0);
    expect(() => playSfx("win")).not.toThrow();
  });
});

describe("forced levels (#25 on Hard, New Game+)", () => {
  it("offers only the forced level, or every level when none or an unknown one is forced", async () => {
    const { offeredLevels } = await import("../minigames/levelPolicy");
    const levels = [[1, "Easy", ""], [2, "Normal", ""], [3, "Hard", ""]];
    expect(offeredLevels(levels, 3)).toEqual([[3, "Hard", ""]]);
    expect(offeredLevels(levels, "3")).toEqual([[3, "Hard", ""]]);
    expect(offeredLevels(levels, undefined)).toEqual(levels);
    expect(offeredLevels(levels, 9)).toEqual(levels);
  });
});
