// ============================================================
// content/scenarioSchema.js — Shared AI scenario contract
//
// The same shape is used by the FastAPI service and the Express
// admin pipeline. Answer-key fields never leave the server before
// a player submits a choice.
// ============================================================

const { z } = require("zod");

const MODULES = ["banking", "corporate", "healthcare", "general"];
const ATTACK_TYPES = ["phishing", "ransomware", "socialEngineering", "insider", "scam"];
const STATUSES = ["draft", "published", "rejected"];

const choiceSchema = z.object({
  id: z.string().trim().min(1).max(40).regex(/^[a-zA-Z0-9_-]+$/),
  text: z.string().trim().min(1).max(300),
});

const scenarioInputSchema = z
  .object({
    title: z.string().trim().min(5).max(150),
    description: z.string().trim().min(20).max(2000),
    module: z.enum(MODULES),
    attackType: z.enum(ATTACK_TYPES),
    difficulty: z.number().int().min(1).max(5),
    choices: z.array(choiceSchema).min(2).max(6),
    correctOptionId: z.string().trim().min(1).max(40),
    explanation: z.string().trim().min(10).max(1200),
    clues: z.array(z.string().trim().min(1).max(300)).max(8).default([]),
  })
  .superRefine((value, ctx) => {
    const ids = value.choices.map((choice) => choice.id);
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({
        code: "custom",
        path: ["choices"],
        message: "Choice ids must be unique.",
      });
    }
    if (!ids.includes(value.correctOptionId)) {
      ctx.addIssue({
        code: "custom",
        path: ["correctOptionId"],
        message: "correctOptionId must reference one of the choices.",
      });
    }
  });

const generationRequestSchema = z.object({
  module: z.enum(MODULES),
  difficulty: z.number().int().min(1).max(5).default(2),
  attackType: z.enum(ATTACK_TYPES).optional(),
  count: z.number().int().min(1).max(3).default(1),
  notes: z.string().trim().max(500).optional(),
  performance: z
    .object({
      missionsCompleted: z.number().int().min(0).default(0),
      averageScore: z.number().int().min(0).default(0),
      recentAccuracy: z.number().min(0).max(100).nullable().optional(),
    })
    .optional()
    .default({}),
});

const statusUpdateSchema = z.object({
  status: z.enum(STATUSES),
});

const toScenarioDocument = (input, meta = {}) => ({
  title: input.title,
  description: input.description,
  module: input.module,
  attackType: input.attackType,
  difficulty: input.difficulty,
  content: {
    choices: input.choices,
    correctOptionId: input.correctOptionId,
    explanation: input.explanation,
    clues: input.clues,
  },
  status: meta.status || "draft",
  source: meta.source || "manual",
  aiModel: meta.aiModel || null,
  fallback: Boolean(meta.fallback),
  generatedAt: meta.generatedAt || null,
  createdBy: meta.createdBy || null,
  updatedBy: meta.updatedBy || null,
  reviewedBy: null,
  reviewedAt: null,
});

// Player-safe projection: no correct answer, explanation, or clues.
const toPublicScenario = (id, data) => ({
  id,
  title: data.title,
  description: data.description,
  module: data.module,
  attackType: data.attackType,
  difficulty: data.difficulty,
  choices: data.content?.choices || [],
  status: data.status,
});

const toAdminScenario = (id, data) => ({
  id,
  ...toScenarioDocument(
    {
      title: data.title,
      description: data.description,
      module: data.module,
      attackType: data.attackType,
      difficulty: data.difficulty,
      choices: data.content?.choices || [],
      correctOptionId: data.content?.correctOptionId || "",
      explanation: data.content?.explanation || "",
      clues: data.content?.clues || [],
    },
    {
      status: data.status,
      source: data.source,
      aiModel: data.aiModel,
      fallback: data.fallback,
      generatedAt: data.generatedAt,
      createdBy: data.createdBy,
      updatedBy: data.updatedBy,
    }
  ),
  reviewedBy: data.reviewedBy || null,
  reviewedAt: data.reviewedAt || null,
  createdAt: data.createdAt || null,
  updatedAt: data.updatedAt || null,
});

module.exports = {
  ATTACK_TYPES,
  MODULES,
  STATUSES,
  generationRequestSchema,
  scenarioInputSchema,
  statusUpdateSchema,
  toAdminScenario,
  toPublicScenario,
  toScenarioDocument,
};

// ============================================================
// CyberCity scenarios (Phase 3+): server/content/scenarios/<location>.js
// One schema per defence type (GAME_PLAN §7), joined on defence.type.
// Text may use {{var}} placeholders; every variant must define every
// placeholder the scenario uses. See docs/SCENARIO_AUTHORING.md.
// ============================================================

const LOCATION_IDS = ["home", "street", "mail", "bank", "office", "hospital", "plant"];
const DEFENCE_TYPES = ["D", "T", "I", "M", "F"];
const CITY_ATTACK_TYPES = [
  "phishing", "smishing", "vishing", "malware", "wifi", "physical", "skimming", "qr",
  "ransomware", "mfa-fatigue", "social-engineering", "bec", "deepfake", "insider",
  "iot", "ics", "brute-force", "password", "privacy", "coordinated",
];
const PHONE_APPS = ["messages", "calls", "authenticator", "mail"];
const UPGRADES = ["password-manager", "vpn", "security-key", "antivirus"];

const slug = z.string().trim().min(1).max(60).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const text = (max) => z.string().trim().min(1).max(max);

const safeOptionSchema = z.object({
  id: slug,
  text: text(200),
  safe: z.boolean(),
  feedback: text(300),
});

const artefactSchema = z.object({
  kind: z.enum(["sms", "email", "popup", "note", "web", "call", "wifi", "push"]),
  from: text(120).optional(),
  subject: text(160).optional(),
  url: text(200).optional(),
  body: text(1200),
});

// An in-world screen: one of the legacy mission viewers (EmailViewer,
// WebPageViewer, SiemViewer, AccessViewer) fed with a view object,
// e.g. a converted mission item.
const screenValue = z.union([z.string().max(1500), z.boolean(), z.array(z.string().max(200)).max(8), z.null()]);
const screenSchema = z.object({
  kind: z.enum(["email", "webpage", "siem", "access"]),
  view: z.record(z.string(), screenValue),
});

const decisionDefence = z.object({
  type: z.literal("D"),
  prompt: text(300),
  artefact: artefactSchema.optional(),
  screen: screenSchema.optional(),
  // An unsafe answer leads into a recovery mini-game instead of ending
  // the encounter (#11: opened the attachment → Ransomware Recovery).
  // Recovering still counts as a breach, with failure meters scaled down.
  recovery: z
    .object({
      gameId: slug,
      prompt: text(300),
      params: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).default({}),
      passScore: z.number().int().min(1),
      failureScale: z.number().min(0).max(1),
    })
    .optional(),
  select: z.enum(["one", "many"]).default("one"),
  options: z.array(safeOptionSchema).min(2).max(6),
  minSafe: z.number().int().min(1).max(6).default(1),
});

const talkChoiceSchema = z.object({
  id: slug,
  text: text(200),
  rating: z.enum(["safe", "risky", "unsafe"]),
  next: slug.optional(),
  end: z.enum(["blocked", "breach"]).optional(),
  feedback: text(300),
});

const talkNodeSchema = z.object({
  speaker: z.enum(["caller", "narrator"]),
  text: text(600),
  timerSec: z.number().int().min(5).max(60).optional(),
  timeoutChoice: slug.optional(), // chosen for the player when the timer runs out
  choices: z.array(talkChoiceSchema).min(2).max(4),
});

const talkDefence = z.object({
  type: z.literal("T"),
  // voiceNote: a recorded message (#12); video: a video call with a
  // stylised avatar whose glitches are the red flags (#20).
  caller: z.object({
    name: text(80),
    role: text(80),
    voiceNote: z.boolean().default(false),
    video: z.boolean().default(false),
  }),
  start: slug,
  nodes: z.record(slug, talkNodeSchema),
});

const investigationDefence = z.object({
  type: z.literal("I"),
  target: z.string().trim().min(3).max(60), // interactable id the camera frames, e.g. "street:atm"
  prompt: text(300),
  hotspots: z
    .array(
      z.object({
        id: slug,
        label: text(80),
        offset: z.tuple([z.number(), z.number(), z.number()]), // metres from the target
        prop: z.enum(["person"]).optional(), // the scene stands a character under the hotspot
        evidence: z.boolean(),
        note: text(300),
      })
    )
    .min(2)
    .max(8),
  minEvidence: z.number().int().min(1).max(8).optional(),
  decision: z.object({
    prompt: text(300),
    options: z.array(safeOptionSchema).min(2).max(4),
  }),
});

const miniGameDefence = z.object({
  type: z.literal("M"),
  gameId: slug,
  prompt: text(300),
  params: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).default({}),
  passScore: z.number().int().min(1),
  // Shown before the game starts (e.g. the SIEM alert on the SOC desk, #18).
  screen: screenSchema.optional(),
  // Red-Flag Hunt / Log Detective content: a screen (or a log) cut into
  // segments; the player marks the warning signs. `flag` / `why` stay on
  // the server (scored there). Log lines are "time|level|source|user|event".
  hunt: z
    .object({
      kind: z.enum(["email", "webpage", "logs"]),
      header: z.record(z.string(), z.string().max(300)),
      segments: z
        .array(z.object({ id: slug, text: text(400), flag: z.boolean(), why: text(200).optional() }))
        .min(4)
        .max(16),
    })
    .optional(),
  // Patch Rush content: flaws to match with fixes. Which fix belongs to
  // which flaw (`fix`, `why`) stays on the server; fixes may include decoys.
  match: z
    .object({
      flaws: z
        .array(z.object({ id: slug, device: text(60), text: text(200), fix: slug, why: text(200) }))
        .min(3)
        .max(8),
      fixes: z.array(z.object({ id: slug, text: text(160) })).min(3).max(10),
    })
    .optional(),
});

// Final event (#28): earlier attacks return at once. The player puts the
// alerts in priority order, then handles each one with its own defence
// (D, T or M from the named scenario + variant) under one timer.
// `priority` (1 = first) and `why` stay on the server. Which scenarios
// a step may name is checked by the loader (content/scenarios/index.js).
const finalDefence = z.object({
  type: z.literal("F"),
  prompt: text(300),
  alert: text(200), // the city-wide alert banner
  timerSec: z.number().int().min(60).max(900),
  steps: z
    .array(
      z.object({
        id: slug,
        scenario: z.string().trim().min(1).max(60), // may be a {{var}}
        variant: z.string().trim().min(1).max(60),
        location: z.enum(LOCATION_IDS),
        label: text(120),
        priority: z.number().int().min(1).max(6),
        why: text(240),
      })
    )
    .min(2)
    .max(4),
});

/** Mini-games whose answer key stays on the server, and the content each needs. */
const SERVER_SCORED = { "red-flag-hunt": "hunt", "log-detective": "hunt", "patch-rush": "match" };

// show: staging props the scene reveals while this encounter is armed
// (e.g. "usb-stick", "qr-sticker"); the scene owns what each one looks like.
const show = z.array(slug).max(4).default([]);
// networks: the Wi-Fi list the phone's Settings app shows while armed.
const networks = z.array(z.object({ ssid: text(40), secure: z.boolean() })).max(6).optional();

const stagingSchema = z.discriminatedUnion("trigger", [
  z.object({ trigger: z.literal("interact"), target: z.string().trim().min(3).max(60), show, networks }),
  z.object({
    trigger: z.literal("phone"),
    app: z.enum(PHONE_APPS),
    delaySec: z.number().min(0).max(300).default(5),
    from: text(80),
    preview: text(200),
    show,
  }),
  z.object({ trigger: z.literal("enter"), delaySec: z.number().min(0).max(300).default(5), show }),
]);

const meterDeltaSchema = z.object({
  security: z.number().int().min(-100).max(100).default(0),
  money: z.number().int().min(-1000000).max(1000000).default(0),
  privacy: z.number().int().min(-100).max(100).default(0),
});

const cityScenarioSchema = z
  .object({
    id: slug,
    number: z.number().int().min(1).max(99),
    location: z.enum(LOCATION_IDS),
    title: text(120),
    attackType: z.enum(CITY_ATTACK_TYPES),
    difficulty: z.number().int().min(1).max(3),
    required: z.boolean().default(true),
    tutorial: z.boolean().default(false), // served first in its location to a new player
    after: z.array(slug).max(6).default([]), // served only once these scenarios are blocked (#28 after #27)
    story: text(800),
    hint: text(160), // Cyber Sense line
    parTimeSec: z.number().int().min(10).max(600),
    staging: stagingSchema,
    variants: z.array(z.object({ id: slug, vars: z.record(z.string(), z.string().max(200)) })).min(3),
    defence: z.discriminatedUnion("type", [decisionDefence, talkDefence, investigationDefence, miniGameDefence, finalDefence]),
    consequences: z.object({
      success: z.object({ xp: z.number().int().min(0).max(1000), meters: meterDeltaSchema.default({}) }),
      failure: z.object({ meters: meterDeltaSchema, flags: z.array(slug).max(4).default([]) }),
      upgrades: z
        .partialRecord(z.enum(UPGRADES), z.object({ failureScale: z.number().min(0).max(1), note: text(200) }))
        .default({}),
    }),
    flagWeights: z.record(slug, z.number().min(0).max(10)).default({}),
    debrief: z.object({
      lesson: text(400),
      redFlags: z.array(text(200)).min(2).max(4),
      action: text(300),
    }),
  })
  .superRefine((s, ctx) => {
    const issue = (path, message) => ctx.addIssue({ code: "custom", path, message });
    const unique = (ids, path) => {
      if (new Set(ids).size !== ids.length) issue(path, "Ids must be unique.");
    };
    unique(s.variants.map((v) => v.id), ["variants"]);

    // Every {{placeholder}} must be filled by every variant.
    const { variants, ...rest } = s;
    const used = new Set([...JSON.stringify(rest).matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]));
    variants.forEach((v, i) => {
      for (const name of used) if (!(name in v.vars)) issue(["variants", i, "vars"], `Missing "${name}".`);
    });

    const d = s.defence;
    const checkOptions = (options, path, minSafe = 1) => {
      unique(options.map((o) => o.id), path);
      const safe = options.filter((o) => o.safe).length;
      if (safe < minSafe) issue(path, `Needs at least ${minSafe} safe option(s).`);
      if (safe === options.length) issue(path, "Needs at least one unsafe option.");
    };
    if (d.type === "D") {
      checkOptions(d.options, ["defence", "options"], d.minSafe);
      if (d.select === "one" && d.minSafe > 1) issue(["defence", "minSafe"], "Single choice allows minSafe 1 only.");
    }
    if (d.type === "M" && SERVER_SCORED[d.gameId] === "hunt") {
      if (!d.hunt) issue(["defence", "hunt"], `${d.gameId} needs hunt content.`);
      else {
        unique(d.hunt.segments.map((g) => g.id), ["defence", "hunt", "segments"]);
        const flags = d.hunt.segments.filter((g) => g.flag);
        if (flags.length < 2) issue(["defence", "hunt", "segments"], "Needs at least two warning signs.");
        if (flags.length === d.hunt.segments.length) issue(["defence", "hunt", "segments"], "Needs some harmless segments too.");
        flags.forEach((g) => !g.why && issue(["defence", "hunt", "segments", g.id], "A warning sign needs a why."));
        if (d.gameId === "log-detective" && d.hunt.kind !== "logs") issue(["defence", "hunt", "kind"], "Log Detective needs kind \"logs\".");
        if (d.hunt.kind === "logs") {
          // Checked as each variant renders it: lines are usually one {{var}}.
          s.variants.forEach((v, vi) => {
            d.hunt.segments.forEach((g) => {
              const line = g.text.replace(/\{\{(\w+)\}\}/g, (_, name) => v.vars[name] ?? "");
              if (line.split("|").length !== 5) issue(["variants", vi, "vars"], `Line ${g.id} is not time|level|source|user|event.`);
            });
          });
        }
      }
    }
    if (d.type === "M" && SERVER_SCORED[d.gameId] === "match") {
      if (!d.match) issue(["defence", "match"], `${d.gameId} needs match content.`);
      else {
        unique(d.match.flaws.map((f) => f.id), ["defence", "match", "flaws"]);
        unique(d.match.fixes.map((f) => f.id), ["defence", "match", "fixes"]);
        const fixIds = new Set(d.match.fixes.map((f) => f.id));
        d.match.flaws.forEach((f, i) => {
          if (!fixIds.has(f.fix)) issue(["defence", "match", "flaws", i, "fix"], `Unknown fix "${f.fix}".`);
          if (d.match.flaws.some((o) => o.id === f.fix)) issue(["defence", "match", "flaws", i, "fix"], "Fix ids must differ from flaw ids.");
        });
        if (d.match.fixes.length < d.match.flaws.length) issue(["defence", "match", "fixes"], "Needs a fix for every flaw.");
      }
    }
    if (d.type === "M" && d.hunt && SERVER_SCORED[d.gameId] !== "hunt") issue(["defence", "hunt"], "Only hunt games take hunt content.");
    if (d.type === "M" && d.match && SERVER_SCORED[d.gameId] !== "match") issue(["defence", "match"], "Only matching games take match content.");
    if (d.type === "I") {
      unique(d.hotspots.map((h) => h.id), ["defence", "hotspots"]);
      const evidence = d.hotspots.filter((h) => h.evidence).length;
      if (evidence === 0) issue(["defence", "hotspots"], "Needs at least one evidence hotspot.");
      if (d.minEvidence && d.minEvidence > evidence) issue(["defence", "minEvidence"], "More than the evidence available.");
      checkOptions(d.decision.options, ["defence", "decision", "options"]);
    }
    if (d.type === "F") {
      unique(d.steps.map((st) => st.id), ["defence", "steps"]);
      const ranks = d.steps.map((st) => st.priority).sort((a, b) => a - b);
      if (ranks.some((r, i) => r !== i + 1)) issue(["defence", "steps"], "Priorities must be 1..n, each once.");
    }
    if (d.type === "T") {
      if (!d.nodes[d.start]) issue(["defence", "start"], "Start node does not exist.");
      let ends = 0;
      for (const [nodeId, node] of Object.entries(d.nodes)) {
        unique(node.choices.map((c) => c.id), ["defence", "nodes", nodeId, "choices"]);
        if (node.timeoutChoice && !node.choices.some((c) => c.id === node.timeoutChoice)) {
          issue(["defence", "nodes", nodeId, "timeoutChoice"], "Not one of the node's choices.");
        }
        node.choices.forEach((c, i) => {
          const path = ["defence", "nodes", nodeId, "choices", i];
          if (Boolean(c.next) === Boolean(c.end)) issue(path, "A choice needs exactly one of next or end.");
          if (c.next && !d.nodes[c.next]) issue(path, `Unknown node "${c.next}".`);
          if (c.next === nodeId) issue(path, "A choice cannot loop to its own node.");
          if (c.end === "blocked") ends += 1;
        });
      }
      if (ends === 0) issue(["defence", "nodes"], "No choice ends the talk as blocked.");
      // The talk must always move towards an end: no cycles between nodes.
      const state = {}; // nodeId → "visiting" | "done"
      const visit = (id) => {
        if (state[id] === "done" || !d.nodes[id]) return false;
        if (state[id] === "visiting") return true;
        state[id] = "visiting";
        const cyclic = d.nodes[id].choices.some((c) => c.next && visit(c.next));
        state[id] = "done";
        return cyclic;
      };
      if (visit(d.start)) issue(["defence", "nodes"], "The talk loops back on itself.");
    }
  });

module.exports.CITY_ATTACK_TYPES = CITY_ATTACK_TYPES;
module.exports.DEFENCE_TYPES = DEFENCE_TYPES;
module.exports.LOCATION_IDS = LOCATION_IDS;
module.exports.SERVER_SCORED = SERVER_SCORED;
module.exports.UPGRADES = UPGRADES;
module.exports.cityScenarioSchema = cityScenarioSchema;
