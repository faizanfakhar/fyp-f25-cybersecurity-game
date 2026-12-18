// ============================================================
// quality.js — phone / low / medium / high render presets and the
// device-capability heuristic that picks one when the player's
// setting is "auto". Pure functions: unit tested.
//
// "phone" (Phase 9) is for the Expo app's WebView and phone
// browsers, aiming at 30 fps on a mid-range Android phone: no
// shadows, pixel ratio capped at 1.5 (phones report 2.5–3), fewer
// NPCs, model textures halved and a short draw distance.
// ============================================================

export const QUALITY_LEVELS = ["phone", "low", "medium", "high"];

export const QUALITY_PRESETS = Object.freeze({
  phone: { id: "phone", shadows: false, maxPixelRatio: 1.5, drawDistance: 70, antialias: false, npcCount: 3, maxTextureSize: 256 },
  low: { id: "low", shadows: false, maxPixelRatio: 1, drawDistance: 90, antialias: false, npcCount: 5, maxTextureSize: null },
  medium: { id: "medium", shadows: false, maxPixelRatio: 1.5, drawDistance: 150, antialias: true, npcCount: 8, maxTextureSize: null },
  high: { id: "high", shadows: true, maxPixelRatio: 2, drawDistance: 240, antialias: true, npcCount: 8, maxTextureSize: null },
});

/** A phone's shorter screen side is at most this many CSS pixels. */
const PHONE_MAX_SHORT_SIDE = 540;

/**
 * Integrated / mobile GPUs share memory bandwidth with the CPU. Measured
 * on an Intel UHD 630: sprint-4 high ≈ 25 fps, medium ≈ 48 fps; after
 * the sprint-13 PBR materials medium ≈ 24 fps and low (Lambert, pixel
 * ratio 1) ≈ 48 fps on the street. So "auto" picks low on these.
 */
const INTEGRATED_GPU = /intel|uhd|iris|hd graphics|mali|adreno|powervr|apple gpu|swiftshader|llvmpipe|software/i;

export function isIntegratedGpu(renderer) {
  return typeof renderer === "string" && INTEGRATED_GPU.test(renderer);
}

/**
 * Pick a preset from what the browser tells us about the device.
 * Missing values are treated as "unknown", not as weak hardware.
 * @param {{ isTouch?: boolean, nativeApp?: boolean, shortSide?: number,
 *   deviceMemory?: number, cores?: number, devicePixelRatio?: number, gpu?: string }} caps
 */
export function detectQuality(caps = {}) {
  const { isTouch = false, nativeApp = false, shortSide, deviceMemory, cores, gpu } = caps;

  // The Expo app and phone browsers: the phone preset (30 fps target,
  // GAME_PLAN §2). Tablets: low.
  if (nativeApp) return "phone";
  if (isTouch) return shortSide !== undefined && shortSide <= PHONE_MAX_SHORT_SIDE ? "phone" : "low";
  // Integrated GPUs cannot carry the PBR presets at 60 fps.
  if (isIntegratedGpu(gpu)) return "low";

  const lowMemory = deviceMemory !== undefined && deviceMemory <= 4;
  const fewCores = cores !== undefined && cores <= 4;
  if (lowMemory || fewCores) return lowMemory && fewCores ? "low" : "medium";

  const bigMemory = deviceMemory === undefined || deviceMemory >= 8;
  const manyCores = cores !== undefined && cores >= 8;
  return bigMemory && manyCores ? "high" : "medium";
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

/**
 * Size of a texture after the preset's cap, keeping the aspect ratio
 * (both sides scaled by the same power of two). null: leave it alone.
 */
export function cappedTextureSize(width, height, maxSize) {
  if (!maxSize || !(width > 0) || !(height > 0)) return null;
  let w = width;
  let h = height;
  while (Math.max(w, h) > maxSize && Math.min(w, h) >= 2) {
    w = Math.floor(w / 2);
    h = Math.floor(h / 2);
  }
  return w === width && h === height ? null : { width: w, height: h };
}

/** Read capabilities from the real browser (not used in tests). */
export function readDeviceCaps() {
  if (typeof window === "undefined") return {};
  const nav = window.navigator ?? {};
  const screen = window.screen ?? {};
  return {
    isTouch: window.matchMedia?.("(pointer: coarse)").matches ?? false,
    nativeApp: Boolean(window.ReactNativeWebView),
    shortSide: screen.width && screen.height ? Math.min(screen.width, screen.height) : undefined,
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
