// ============================================================
// accessibility.js — applies the display settings to <html>:
// text size, colour-safe palette and reduced motion (CSS in
// index.css). Runs for the whole app, not only the game.
// ============================================================

import { useSettingsStore } from "./game/store/settingsStore";

/** The <html> classes for a settings object (pure, tested). */
export function rootClasses({ textSize, colourSafe, reducedMotion }) {
  const out = [];
  if (textSize === "large") out.push("text-large");
  if (textSize === "xlarge") out.push("text-xlarge");
  if (colourSafe) out.push("colour-safe");
  if (reducedMotion) out.push("reduce-motion");
  return out;
}

const ALL = ["text-large", "text-xlarge", "colour-safe", "reduce-motion"];

export function startAccessibility(root = document.documentElement) {
  const apply = (s) => {
    const want = rootClasses(s);
    for (const c of ALL) root.classList.toggle(c, want.includes(c));
  };
  apply(useSettingsStore.getState());
  return useSettingsStore.subscribe(apply);
}
