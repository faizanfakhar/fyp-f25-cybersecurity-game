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
};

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
  return list;
}

const SCENARIOS = Object.freeze(loadScenarios());
const SCENARIO_BY_ID = Object.freeze(Object.fromEntries(SCENARIOS.map((s) => [s.id, s])));

module.exports = { SCENARIOS, SCENARIO_BY_ID, loadScenarios };
