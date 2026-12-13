const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  scenarioInputSchema,
  toPublicScenario,
  toScenarioDocument,
} = require("../content/scenarioSchema");

const validScenario = {
  title: "Suspicious Wire Request",
  description: "A supplier asks for an urgent change to banking details by email.",
  module: "banking",
  attackType: "phishing",
  difficulty: 3,
  choices: [
    { id: "verify", text: "Verify through a known phone number." },
    { id: "pay", text: "Pay using the new details immediately." },
  ],
  correctOptionId: "verify",
  explanation: "Independent verification prevents supplier fraud.",
  clues: ["The request changes banking details unexpectedly."],
};

test("scenario schema accepts a complete answer-key payload", () => {
  const result = scenarioInputSchema.safeParse(validScenario);
  assert.equal(result.success, true);
});

test("scenario schema rejects an unknown correct option", () => {
  const result = scenarioInputSchema.safeParse({
    ...validScenario,
    correctOptionId: "missing",
  });
  assert.equal(result.success, false);
});

test("scenario schema rejects duplicate choice ids", () => {
  const result = scenarioInputSchema.safeParse({
    ...validScenario,
    choices: [
      { id: "same", text: "First choice." },
      { id: "same", text: "Second choice." },
    ],
    correctOptionId: "same",
  });
  assert.equal(result.success, false);
});

test("public projection omits answer-key material", () => {
  const document = toScenarioDocument(validScenario, { status: "published" });
  const publicScenario = toPublicScenario("scenario-1", document);

  assert.equal(publicScenario.id, "scenario-1");
  assert.equal(publicScenario.choices.length, 2);
  assert.equal("correctOptionId" in publicScenario, false);
  assert.equal("explanation" in publicScenario, false);
  assert.equal("clues" in publicScenario, false);
  assert.equal(JSON.stringify(publicScenario).includes("Verify through"), true);
});
