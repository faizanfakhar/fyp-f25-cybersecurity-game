import { describe, expect, it } from "vitest";
import {
  LEVELS, STARTS, attack, brokenFlows, createRound, isWin, levelMap, reach, scoreRound, solution, toggleDmz, toggleFirewall,
} from "../minigames/segmentPlant";

const apply = (round, plan) => {
  let r = round;
  for (const id of plan.firewalls) r = toggleFirewall(r, id);
  for (const id of plan.dmz) r = toggleDmz(r, id);
  return r;
};

/** Every combination of firewalls (within budget) and DMZ choices. */
function* everySetup(round) {
  const links = round.map.links.map((l) => l.id);
  const servers = round.map.nodes.filter((n) => n.dmzable).map((n) => n.id);
  const subsets = (list, max) => {
    const out = [[]];
    for (const item of list) {
      const size = out.length; // only the subsets that existed before this item
      for (let i = 0; i < size; i += 1) if (out[i].length < max) out.push([...out[i], item]);
    }
    return out;
  };
  for (const firewalls of subsets(links, round.budget.firewalls)) {
    for (const dmz of subsets(servers, round.budget.dmz)) yield { firewalls, dmz };
  }
}

describe("Segment the Plant", () => {
  it("levels add forgotten links and tighten the budget and timer", () => {
    expect(levelMap(1).links.length).toBeLessThan(levelMap(2).links.length);
    expect(levelMap(2).links.length).toBeLessThan(levelMap(3).links.length);
    expect(LEVELS[1].timeSec).toBeGreaterThan(LEVELS[3].timeSec);
    expect(levelMap(1).nodes.some((n) => n.id === "vendor")).toBe(false);
    expect(levelMap(3).links.some((l) => l.id === "office-controller")).toBe(true);
  });

  it("an untouched network lets the attacker reach the control systems", () => {
    for (const level of [1, 2, 3]) {
      const out = attack(createRound(level, { start: "office" }));
      expect(out.path[0]).toBe("office");
      expect(out.otReached.length).toBeGreaterThan(0);
      expect(scoreRound(createRound(level))).toBeLessThan(600);
    }
  });

  it("the attack path is a real chain of open links", () => {
    const round = createRound(1, { start: "mail" });
    const { path } = attack(round);
    for (let i = 1; i < path.length; i += 1) {
      expect(round.map.links.some((l) => (l.a === path[i - 1] && l.b === path[i]) || (l.b === path[i - 1] && l.a === path[i]))).toBe(true);
    }
  });

  it("a DMZ server is reachable from both sides but never passed through", () => {
    const round = toggleFirewall(toggleDmz(createRound(1), "historian"), "files-ews");
    expect(reach(round, "office").has("historian")).toBe(true);
    expect(reach(round, "office").has("hmi")).toBe(false); // not via the historian
    expect(reach(round, "historian").has("hmi")).toBe(true); // it still collects readings
  });

  it("the reference plan wins on every level from every foothold", () => {
    for (const level of [1, 2, 3]) {
      for (const start of STARTS) {
        const round = apply(createRound(level, { start }), solution(level));
        expect(attack(round).path, `${level} ${start}`).toBeNull();
        expect(brokenFlows(round)).toEqual([]);
        expect(isWin(scoreRound(round))).toBe(true);
      }
    }
  });

  it("firewalling the historian's links instead of using the DMZ breaks the plant", () => {
    let round = createRound(1);
    round = toggleFirewall(round, "historian-hmi");
    round = toggleFirewall(round, "files-ews");
    expect(attack(round).path).toBeNull();
    expect(brokenFlows(round).map((f) => f.label)).toEqual(["The historian collects readings"]);
    expect(scoreRound(round)).toBeLessThan(600);
  });

  it("every winning setup on Easy and Normal uses the DMZ (brute force)", () => {
    for (const level of [1, 2]) {
      let wins = 0;
      for (const plan of everySetup(createRound(level))) {
        const round = apply(createRound(level), plan);
        if (isWin(scoreRound(round))) {
          wins += 1;
          expect(plan.dmz).toContain("historian");
        }
      }
      expect(wins).toBeGreaterThan(0);
    }
  });

  it("budgets are enforced and toggles undo", () => {
    let round = createRound(1);
    round = toggleFirewall(round, "files-ews");
    round = toggleFirewall(round, "mail-office");
    const full = toggleFirewall(round, "office-files");
    expect(full.firewalls).toHaveLength(2);
    expect(toggleFirewall(full, "files-ews").firewalls).toEqual(["mail-office"]);
    expect(toggleDmz(createRound(1), "office").dmz).toEqual([]); // not a shared server
    expect(toggleFirewall(createRound(1), "internet-vendor").firewalls).toEqual([]); // not on Easy's map
  });

  it("scores: a win is 700+, spare firewalls add points, losses stay under 600", () => {
    expect(scoreRound(apply(createRound(1), solution(1)))).toBe(850); // 1 of 2 firewalls spare
    expect(scoreRound(apply(createRound(3), solution(3)))).toBe(700); // exact budget
    expect(scoreRound(apply(createRound(3), solution(2)))).toBeLessThan(600); // missed the test cable
  });

  it("an unknown foothold falls back to the office PCs", () => {
    expect(createRound(2, { start: "nowhere" }).start).toBe("office");
  });
});
