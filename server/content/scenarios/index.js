// ============================================================
// content/scenarios — every CyberCity scenario, validated once at
// load time. A malformed scenario stops the server from starting
// (and fails `npm test`), so broken content never reaches players.
// ============================================================

const { cityScenarioSchema } = require("../scenarioSchema");
const { MINIGAMES } = require("../minigames");

const SOURCES = {
  home: require("./home"),
  street: require("./street"),
  mail: require("./mail"),
  bank: require("./bank"),
  office: require("./office"),
  hospital: require("./hospital"),
  plant: require("./plant"),
};

// A final-event step (#28) replays another scenario's defence: it must be
// a Decision, Talk or mini-game (no 3D investigation, no other final).
const STEP_TYPES = ["D", "T", "M"];
const fill = (str, vars) => str.replace(/\{\{(\w+)\}\}/g, (m, name) => vars[name] ?? m);

function checkReferences(list) {
  const byId = Object.fromEntries(list.map((s) => [s.id, s]));
  for (const s of list) {
    for (const id of s.after) if (!byId[id]) throw new Error(`Scenario ${s.id} waits for unknown scenario "${id}".`);
    if (s.defence.type !== "F") continue;
    for (const v of s.variants) {
      for (const step of s.defence.steps) {
        const target = byId[fill(step.scenario, v.vars)];
        const where = `Scenario ${s.id}, variant ${v.id}, step ${step.id}`;
        if (!target) throw new Error(`${where}: unknown scenario "${fill(step.scenario, v.vars)}".`);
        if (!STEP_TYPES.includes(target.defence.type)) throw new Error(`${where}: ${target.id} is type ${target.defence.type}; steps must be D, T or M.`);
        const variant = fill(step.variant, v.vars);
        if (!target.variants.some((tv) => tv.id === variant)) throw new Error(`${where}: ${target.id} has no variant "${variant}".`);
      }
    }
  }
}

function loadScenarios(sources = SOURCES) {
  const list = [];
  for (const [file, scenarios] of Object.entries(sources)) {
    scenarios.forEach((raw, i) => {
      const result = cityScenarioSchema.safeParse(raw);
      if (!result.success) {
        const issues = result.error.issues.map((x) => `  ${x.path.join(".")}: ${x.message}`).join("\n");
        throw new Error(`Invalid scenario ${raw?.id ?? `#${i}`} in scenarios/${file}.js:\n${issues}`);
      }
      if (result.data.defence.type === "M" && !MINIGAMES[result.data.defence.gameId]) {
        throw new Error(`Scenario ${raw.id} uses unknown mini-game "${result.data.defence.gameId}".`);
      }
      if (result.data.location !== file) {
        throw new Error(`Scenario ${raw.id} is in scenarios/${file}.js but says location "${result.data.location}".`);
      }
      list.push(Object.freeze(result.data));
    });
  }
  const ids = list.map((s) => s.id);
  const dupe = ids.find((id, i) => ids.indexOf(id) !== i);
  if (dupe) throw new Error(`Duplicate scenario id "${dupe}".`);
  checkReferences(list);
  return list;
}

const SCENARIOS = Object.freeze(loadScenarios());
const SCENARIO_BY_ID = Object.freeze(Object.fromEntries(SCENARIOS.map((s) => [s.id, s])));

module.exports = { SCENARIOS, SCENARIO_BY_ID, loadScenarios };
