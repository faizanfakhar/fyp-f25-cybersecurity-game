import { describe, it, expect } from "vitest";
import { needleAngle, SWEEP, boardReadings } from "../scenes/kit/hmi";
import { humGain } from "../systems/ambience";

describe("analogue gauge needles", () => {
  it("sweeps 270° from min (left) to max (right) through straight up", () => {
    expect(needleAngle(0, 0, 100)).toBeCloseTo(SWEEP / 2);
    expect(needleAngle(50, 0, 100)).toBeCloseTo(0);
    expect(needleAngle(100, 0, 100)).toBeCloseTo(-SWEEP / 2);
  });

  it("pins out-of-range readings to the stops", () => {
    expect(needleAngle(-20, 0, 100)).toBeCloseTo(needleAngle(0, 0, 100));
    expect(needleAngle(9000, 0, 4000)).toBeCloseTo(needleAngle(4000, 0, 4000));
  });

  it("a drifted turbine reading turns visibly further than normal", () => {
    const normal = needleAngle(3000, 0, 4000);
    const drifted = needleAngle(3410, 0, 4000);
    expect(normal - drifted).toBeGreaterThan(0.2); // ≈ 24°, readable at a glance
  });
});

describe("gauge board readings (#27)", () => {
  it("reads each side's value from the hotspot labels the panel shows", () => {
    const r = boardReadings([
      { id: "hmi-speed", label: "HMI: Unit 2 turbine speed 3,000 rpm" },
      { id: "gauge-speed", label: "Gauge: turbine speed 3,360 rpm" },
      { id: "hmi-pressure", label: "HMI: steam pressure 58 bar" },
      { id: "gauge-pressure", label: "Gauge: steam pressure 59 bar" },
      { id: "hmi-flow", label: "HMI: cooling pump flow 455 m³/h" },
      { id: "gauge-flow", label: "Gauge: cooling pump flow 290 m³/h" },
      { id: "hmi-temp", label: "HMI: bearing temperature 69 °C" },
      { id: "gauge-temp", label: "Gauge: bearing temperature 69 °C" },
    ]);
    expect(r).toEqual({ hmi: { speed: 3000, pressure: 58, flow: 455, temp: 69 }, gauge: { speed: 3360, pressure: 59, flow: 290, temp: 69 } });
  });

  it("ignores labels it can't read", () => {
    expect(boardReadings([{ id: "x", label: "Something else" }])).toEqual({ hmi: {}, gauge: {} });
    expect(boardReadings()).toEqual({ hmi: {}, gauge: {} });
  });
});

describe("plant hum", () => {
  it("follows the volume setting and stays quiet", () => {
    expect(humGain(0)).toBe(0);
    expect(humGain(1)).toBeCloseTo(0.05);
    expect(humGain(0.5)).toBeCloseTo(0.025);
    expect(humGain(4)).toBeCloseTo(0.05);
    expect(humGain(undefined)).toBe(0);
  });
});

describe("ending content", async () => {
  const { CAPTIONS, CREDITS, ATTACK_NAMES, attackName, playTime, blockRate } = await import("../ui/ending/endingContent");
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");

  it("names every attack type the server knows", () => {
    const schema = readFileSync(fileURLToPath(new URL("../../../../../server/content/scenarioSchema.js", import.meta.url)), "utf8");
    const list = schema.match(/const CITY_ATTACK_TYPES = \[([^\]]+)\]/)[1].match(/"([^"]+)"/g).map((t) => t.slice(1, -1));
    expect(list.length).toBeGreaterThan(10);
    for (const type of list) expect(ATTACK_NAMES[type], type).toBeTruthy();
    expect(attackName("something-new")).toBe("something new");
  });

  it("formats play time and block rate", () => {
    expect(playTime(0)).toBe("under a minute");
    expect(playTime(47 * 60000 + 5000)).toBe("47 min");
    expect(playTime(72 * 60000)).toBe("1 h 12 min");
    expect(blockRate(0, 0)).toBe(0);
    expect(blockRate(27, 30)).toBe(90);
  });

  it("captions are short enough to read and the credits name the asset packs", () => {
    for (const [text, sec] of CAPTIONS) expect(text.split(" ").length / sec).toBeLessThan(4.5); // words per second
    const credits = CREDITS.flatMap(([, lines]) => lines).join(" ");
    for (const pack of ["Kenney", "City Kit", "Car Kit", "Furniture Kit", "Mini Characters", "CC0"]) expect(credits).toContain(pack);
  });
});
