// ============================================================
// poolPreview.js — plain helpers for the admin variant pool page.
// The server sends each pool entry's in-game payloads (staging and
// defence, the same ones a player gets); these turn them into what
// the preview shows and diff a draft against the content variant.
// ============================================================

/** Slots whose value differs from the content variant's. */
export function changedSlots(vars = {}, original = {}) {
  return Object.keys(vars).filter((k) => vars[k] !== original[k]);
}

/** Readable slot name: "fromName" → "from name", "log_3" → "log 3". */
export const slotLabel = (name) =>
  name.replace(/_/g, " ").replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase();

/** A log line slot is shown as columns (time · level · source · user · event). */
export const isLogLine = (value) => typeof value === "string" && value.split("|").length === 5;

/**
 * The text blocks a player would see, in order. Visual pieces (the
 * artefact and the screen) are rendered by the game's own components;
 * these are the rest.
 */
export function previewBlocks(preview) {
  if (!preview) return [];
  const blocks = [];
  const st = preview.staging?.staging;
  if (st?.from || st?.preview) blocks.push({ kind: "notification", title: st.from || "", text: st.preview || "", app: st.app || "" });
  if (preview.story) blocks.push({ kind: "story", text: preview.story });
  const d = preview.defence;
  if (!d) return blocks;
  if (d.prompt) blocks.push({ kind: "prompt", text: d.prompt });
  if (d.type === "D" || d.type === "I") {
    const options = d.type === "I" ? d.decision.options : d.options;
    if (d.type === "I") blocks.push({ kind: "list", title: "Things to inspect", items: d.hotspots.map((h) => h.label) });
    blocks.push({ kind: "list", title: d.type === "I" ? d.decision.prompt : "Choices", items: options.map((o) => o.text) });
  }
  if (d.type === "T") {
    blocks.push({ kind: "dialogue", title: d.node.speaker || d.caller?.name || "Caller", text: d.node.text });
    blocks.push({ kind: "list", title: "Replies", items: d.node.choices.map((c) => c.text) });
  }
  if (d.type === "M") {
    if (d.hunt) {
      const lines = d.hunt.segments.map((g) => (d.hunt.kind === "logs" ? g.text.split("|").join(" · ") : g.text));
      blocks.push({ kind: "segments", title: d.hunt.header?.app || "Message", items: lines, mono: d.hunt.kind === "logs" });
    }
    if (d.match) blocks.push({ kind: "list", title: "Flaws", items: d.match.flaws.map((f) => `${f.device}: ${f.text}`) });
    blocks.push({ kind: "meta", text: `Mini-game: ${d.gameId}` });
  }
  return blocks;
}
