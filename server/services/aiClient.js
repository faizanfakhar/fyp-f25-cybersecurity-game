// ============================================================
// services/aiClient.js — Internal client for the FastAPI service
//
// The AI service is private. Express adds the shared internal key
// and never exposes the AI service URL or raw provider errors to
// the browser.
// ============================================================

const AI_SERVICE_URL = (process.env.AI_SERVICE_URL || "http://localhost:8001").replace(
  /\/$/,
  ""
);
const INTERNAL_API_KEY = process.env.INTERNAL_API_KEY || "";

const httpError = (status, message, details) => {
  const error = new Error(message);
  error.status = status;
  if (details) error.details = details;
  return error;
};

const request = async (path, body, timeoutMs) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${AI_SERVICE_URL}${path}`, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        ...(INTERNAL_API_KEY ? { "X-Internal-Key": INTERNAL_API_KEY } : {}),
      },
      body: JSON.stringify(body),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      console.error("AI service error:", response.status, data.detail || data.error);
      throw httpError(502, "AI service is temporarily unavailable.");
    }
    return data;
  } catch (error) {
    if (error.status) throw error;
    if (error.name === "AbortError") {
      throw httpError(504, "AI service timed out. Please try again.");
    }
    console.error("AI service request failed:", error.message);
    throw httpError(502, "AI service is temporarily unavailable.");
  } finally {
    clearTimeout(timer);
  }
};

const generateScenarios = (payload) =>
  request("/v1/scenarios/generate", payload, 10000);

const validateScenario = (payload) =>
  request("/v1/scenarios/validate", payload, 5000);

const chat = (payload) => request("/v1/chat", payload, 8000);

// Variant drafts can wait out a few 429 backoffs and one retry.
const generateVariants = (payload) => request("/v1/scenarios/variants", payload, 90000);

const buddy = (payload) => request("/v1/buddy", payload, 10000);

// A debrief tip must not hold up the debrief: short timeout, fixed tip on failure.
const tip = (payload) => request("/v1/tips", payload, 5000);

module.exports = { buddy, chat, generateScenarios, generateVariants, tip, validateScenario };
