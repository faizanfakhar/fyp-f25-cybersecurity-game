// ============================================================
// settingsSync.js — keeps the settings store and the player's
// profile in step (Phase 10: "settings saved per user").
//   sign-in: the profile's settings win; if there are none yet,
//            the device's settings are uploaded
//   change:  saved to the profile 1 s after the last change
// Offline or a failed save never blocks play: the local copy
// stays, and the next change tries again.
// ============================================================

import { useSettingsStore, pickSettings } from "../game/store/settingsStore";
import { fetchMySettings, saveMySettings } from "./apiService";

const DEBOUNCE_MS = 1000;

/** Fields that differ between two settings objects (pure, tested). */
export function changedSettings(prev, next) {
  const out = {};
  for (const [k, v] of Object.entries(next)) if (JSON.stringify(v) !== JSON.stringify(prev?.[k])) out[k] = v;
  return out;
}

/**
 * @param {{ fetch?: Function, save?: Function, debounceMs?: number }} deps injectable for tests
 * @returns {() => void} stop
 */
export function startSettingsSync({ fetch = fetchMySettings, save = saveMySettings, debounceMs = DEBOUNCE_MS } = {}) {
  let stopped = false;
  let timer = null;
  let saved = null; // what the profile holds, as far as we know
  let applying = false;

  const flush = async () => {
    timer = null;
    if (stopped || saved === null) return;
    const now = pickSettings(useSettingsStore.getState());
    const diff = changedSettings(saved, now);
    if (!Object.keys(diff).length) return;
    try {
      await save(diff);
      saved = { ...saved, ...diff };
    } catch {
      /* stays local; retried with the next change */
    }
  };

  const unsubscribe = useSettingsStore.subscribe(() => {
    if (applying || stopped) return;
    clearTimeout(timer);
    timer = setTimeout(flush, debounceMs);
  });

  (async () => {
    try {
      const { settings } = await fetch();
      if (stopped) return;
      if (settings && Object.keys(settings).length) {
        applying = true;
        useSettingsStore.getState().applySettings(settings);
        applying = false;
        saved = pickSettings(useSettingsStore.getState());
        // Anything the profile lacked (new options) is filled in next.
        if (Object.keys(changedSettings(settings, saved)).length) timer = setTimeout(flush, debounceMs);
      } else {
        saved = {};
        await flush();
      }
    } catch {
      saved = null; // offline: keep the local settings, no uploads this session
    }
  })();

  return () => {
    stopped = true;
    clearTimeout(timer);
    unsubscribe();
  };
}
