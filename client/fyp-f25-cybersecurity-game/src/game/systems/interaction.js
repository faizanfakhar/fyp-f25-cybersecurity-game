// ============================================================
// interaction.js — which interactable the player can use.
// Pure logic (no three.js): scenes register objects with an id,
// label and radius; every frame the picker chooses the one the
// prompt shows. Unit tested.
//
// Rules
//  - only objects whose radius contains the player (XZ distance,
//    and a vertical reach so a floor above does not count)
//  - disabled objects are skipped
//  - objects in front of the player win over ones behind them:
//    score = distance, plus a penalty when outside the facing cone
//  - ties keep the current target, so the prompt does not flicker
// ============================================================

export const DEFAULT_RADIUS = 1.8;
export const VERTICAL_REACH = 2.2;
const BEHIND_PENALTY = 1.5; // metres added when the object is behind
const STICKY_BONUS = 0.15; // metres the current target gets as a head start

/**
 * @typedef {{ id: string, label: string, verb?: string, kind?: string,
 *   position: {x:number,y:number,z:number}, radius?: number,
 *   enabled?: boolean, data?: object }} Interactable
 */

/**
 * @param {{x:number,y:number,z:number}} player
 * @param {Interactable[]} items
 * @param {{ facing?: {x:number,z:number}, currentId?: string|null }} [opts]
 * @returns {Interactable|null}
 */
export function pickInteractable(player, items, { facing, currentId = null } = {}) {
  let best = null;
  let bestScore = Infinity;
  for (const item of items) {
    if (item.enabled === false) continue;
    const dx = item.position.x - player.x;
    const dz = item.position.z - player.z;
    const dy = Math.abs(item.position.y - player.y);
    const dist = Math.hypot(dx, dz);
    const radius = item.radius ?? DEFAULT_RADIUS;
    if (dist > radius || dy > VERTICAL_REACH) continue;

    let score = dist;
    if (facing && dist > 0.001) {
      const dot = (dx * facing.x + dz * facing.z) / dist;
      if (dot < 0) score += BEHIND_PENALTY;
    }
    if (item.id === currentId) score -= STICKY_BONUS;

    if (score < bestScore) {
      bestScore = score;
      best = item;
    }
  }
  return best;
}

/** Text the prompt shows, e.g. "Inspect laptop". */
export function promptText(item) {
  if (!item) return "";
  return `${item.verb ?? "Inspect"} ${item.label}`;
}

/**
 * Keeps a scene's interactables and reports when the target changes.
 * onChange(item|null) fires only on change, so React re-renders rarely.
 */
export class InteractionRegistry {
  constructor(onChange = () => {}) {
    this.items = new Map();
    this.current = null;
    this.onChange = onChange;
  }

  register(item) {
    if (!item?.id) throw new Error("Interactable needs an id");
    this.items.set(item.id, { radius: DEFAULT_RADIUS, enabled: true, ...item });
    return () => this.unregister(item.id);
  }

  unregister(id) {
    this.items.delete(id);
    if (this.current?.id === id) this.setCurrent(null);
  }

  setEnabled(id, enabled) {
    const item = this.items.get(id);
    if (item) item.enabled = enabled;
  }

  update(player, facing) {
    const next = pickInteractable(player, [...this.items.values()], {
      facing,
      currentId: this.current?.id ?? null,
    });
    if ((next?.id ?? null) !== (this.current?.id ?? null)) this.setCurrent(next);
    return this.current;
  }

  setCurrent(item) {
    this.current = item;
    this.onChange(item);
  }

  clear() {
    this.items.clear();
    if (this.current) this.setCurrent(null);
  }
}
