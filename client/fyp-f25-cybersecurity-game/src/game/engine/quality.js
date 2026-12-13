// ============================================================
// quality.js — low / medium / high render presets and the
// device-capability heuristic that picks one when the player's
// setting is "auto". Pure functions: unit tested.
// ============================================================

export const QUALITY_LEVELS = ["low", "medium", "high"];

export const QUALITY_PRESETS = Object.freeze({
  low: { id: "low", shadows: false, maxPixelRatio: 1, drawDistance: 90, antialias: false },
  medium: { id: "medium", shadows: false, maxPixelRatio: 1.5, drawDistance: 150, antialias: true },
  high: { id: "high", shadows: true, maxPixelRatio: 2, drawDistance: 240, antialias: true },
});

/**
 * Pick a preset from what the browser tells us about the device.
 * Missing values are treated as "unknown", not as weak hardware.
 * @param {{ isTouch?: boolean, deviceMemory?: number, cores?: number, devicePixelRatio?: number }} caps
 */
export function detectQuality(caps = {}) {
  const { isTouch = false, deviceMemory, cores } = caps;

  // Phones and tablets: always low (30 fps target, see GAME_PLAN §2).
  if (isTouch) return "low";

  const lowMemory = deviceMemory !== undefined && deviceMemory <= 4;
  const fewCores = cores !== undefined && cores <= 4;
  if (lowMemory || fewCores) return lowMemory && fewCores ? "low" : "medium";

  const bigMemory = deviceMemory === undefined || deviceMemory >= 8;
  const manyCores = cores !== undefined && cores >= 8;
  return bigMemory && manyCores ? "high" : "medium";
}

/** Read capabilities from the real browser (not used in tests). */
export function readDeviceCaps() {
  if (typeof window === "undefined") return {};
  const nav = window.navigator ?? {};
  return {
    isTouch: window.matchMedia?.("(pointer: coarse)").matches ?? false,
    deviceMemory: nav.deviceMemory,
    cores: nav.hardwareConcurrency,
    devicePixelRatio: window.devicePixelRatio,
  };
}

/**
 * Turn a setting ("auto" | level) into a concrete preset with the
 * pixel ratio already clamped to the device.
 */
export function resolveQuality(setting, caps = {}) {
  const level = QUALITY_LEVELS.includes(setting) ? setting : detectQuality(caps);
  const preset = QUALITY_PRESETS[level];
  const dpr = caps.devicePixelRatio ?? 1;
  return { ...preset, pixelRatio: Math.min(dpr, preset.maxPixelRatio) };
}
