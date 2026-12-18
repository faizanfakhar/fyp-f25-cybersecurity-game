// ============================================================
// motion.js — reduced-motion helpers (Phase 10 accessibility).
// With "Reduce motion" on: no camera shake, blinking lights stay
// steady and flicker stops. Nothing ever flashes faster than 3 Hz
// (WCAG 2.3.1), with or without the setting.
// ============================================================

import { useSettingsStore } from "../store/settingsStore";

export const MAX_FLASH_HZ = 3;

export const reducedMotion = () => Boolean(useSettingsStore.getState().reducedMotion);

/** Angular rate (rad/s) capped so an on/off blink stays under MAX_FLASH_HZ. */
export const safeRate = (rate) => Math.min(rate, MAX_FLASH_HZ * 2 * Math.PI);

/** On/off blink at a rate (rad/s); steady "on" under reduced motion. */
export const blinkOn = (t, rate, phase = 0, calm = reducedMotion()) => (calm ? true : Math.sin(t * safeRate(rate) + phase) > 0);

/** Short flicker pulses; never under reduced motion. */
export const flickerOn = (t, rate, phase = 0, threshold = 0.6, calm = reducedMotion()) =>
  calm ? false : Math.sin(t * safeRate(rate) + phase) > threshold;

/** Smooth 0..1 pulse; a constant mid value under reduced motion. */
export const pulse01 = (t, rate, phase = 0, calm = reducedMotion()) => (calm ? 0.5 : 0.5 + 0.5 * Math.sin(t * rate + phase));

/** Phaser camera shake, skipped under reduced motion. */
export const shakeCamera = (camera, duration, intensity) => {
  if (!reducedMotion()) camera.shake(duration, intensity);
};
