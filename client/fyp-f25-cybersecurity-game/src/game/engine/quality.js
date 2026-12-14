// ============================================================
// quality.js — low / medium / high render presets and the
// device-capability heuristic that picks one when the player's
// setting is "auto". Pure functions: unit tested.
// ============================================================

export const QUALITY_LEVELS = ["low", "medium", "high"];

export const QUALITY_PRESETS = Object.freeze({
  low: { id: "low", shadows: false, maxPixelRatio: 1, drawDistance: 90, antialias: false, npcCount: 5 },
  medium: { id: "medium", shadows: false, maxPixelRatio: 1.5, drawDistance: 150, antialias: true, npcCount: 8 },
  high: { id: "high", shadows: true, maxPixelRatio: 2, drawDistance: 240, antialias: true, npcCount: 8 },
});

/**
 * Integrated / mobile GPUs share memory bandwidth with the CPU. Measured
 * on an Intel UHD 630 (sprint-4): high ≈ 25 fps, medium ≈ 48 fps, so
 * "auto" never picks high on these.
 */
const INTEGRATED_GPU = /intel|uhd|iris|hd graphics|mali|adreno|powervr|apple gpu|swiftshader|llvmpipe|software/i;

export function isIntegratedGpu(renderer) {
  return typeof renderer === "string" && INTEGRATED_GPU.test(renderer);
}

/**
 * Pick a preset from what the browser tells us about the device.
 * Missing values are treated as "unknown", not as weak hardware.
 * @param {{ isTouch?: boolean, deviceMemory?: number, cores?: number,
 *   devicePixelRatio?: number, gpu?: string }} caps
 */
export function detectQuality(caps = {}) {
  const { isTouch = false, deviceMemory, cores, gpu } = caps;

  // Phones and tablets: always low (30 fps target, see GAME_PLAN §2).
  if (isTouch) return "low";
  const integrated = isIntegratedGpu(gpu);

  const lowMemory = deviceMemory !== undefined && deviceMemory <= 4;
  const fewCores = cores !== undefined && cores <= 4;
  if (lowMemory || fewCores) return lowMemory && fewCores ? "low" : "medium";

  const bigMemory = deviceMemory === undefined || deviceMemory >= 8;
  const manyCores = cores !== undefined && cores >= 8;
  return bigMemory && manyCores && !integrated ? "high" : "medium";
}

let cachedGpu;
/** GPU name from WEBGL_debug_renderer_info, read once. */
function readGpu() {
  if (cachedGpu !== undefined) return cachedGpu;
  cachedGpu = null;
  try {
    const gl = document.createElement("canvas").getContext("webgl");
    const ext = gl?.getExtension("WEBGL_debug_renderer_info");
    cachedGpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null;
    gl?.getExtension("WEBGL_lose_context")?.loseContext(); // do not keep a context alive
  } catch {
    cachedGpu = null;
  }
  return cachedGpu;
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
    gpu: readGpu(),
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
