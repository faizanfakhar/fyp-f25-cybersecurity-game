// ============================================================
// services/shopService.js — the upgrades shop (GAME_PLAN §4).
// Server-authoritative: price, balance and ownership are checked
// and written in one transaction; the client only names the upgrade.
// ============================================================

const { Timestamp } = require("firebase-admin/firestore");
const { db } = require("./firebaseAdmin");
const { SCENARIOS } = require("../content/scenarios");
const { UPGRADE_CATALOGUE, UPGRADE_BY_ID } = require("../content/upgrades");
const rules = require("./encounterRules");

const httpError = (status, message) => Object.assign(new Error(message), { status });

const SHOP_LOCATION = "bank";

/** Which scenarios an upgrade changes, and how (for the shop card). */
const effectsOf = (upgradeId) =>
  SCENARIOS.filter((s) => s.consequences.upgrades?.[upgradeId]).map((s) => ({
    scenarioId: s.id,
    title: s.title,
    damage: Math.round(s.consequences.upgrades[upgradeId].failureScale * 100), // % of the damage still taken
  }));

/** Pure: can this world buy this upgrade? Returns the next world or { error }. */
const purchase = (world, upgradeId) => {
  const item = UPGRADE_BY_ID[upgradeId];
  if (!item) return { error: "Unknown upgrade.", status: 404 };
  if (!world.unlockedLocations.includes(SHOP_LOCATION)) return { error: "The shop is at SecureBank, which is still locked.", status: 403 };
  if (world.upgrades.includes(upgradeId)) return { error: "You already own this upgrade.", status: 409 };
  if (world.meters.money < item.price) return { error: "Not enough money in your Bank Balance.", status: 409 };
  return {
    world: {
      ...world,
      meters: { ...world.meters, money: world.meters.money - item.price },
      upgrades: [...world.upgrades, upgradeId],
      flags: world.flags.filter((f) => !item.clearsFlags.includes(f)),
    },
    clearedFlags: world.flags.filter((f) => item.clearsFlags.includes(f)),
  };
};

const readWorld = async (tx, uid) => {
  const ref = db.collection("users").doc(uid);
  const snap = await tx.get(ref);
  if (!snap.exists) throw httpError(404, "User profile not found.");
  const world = rules.normalizeWorldState(snap.data().worldState);
  world.unlockedLocations = rules.unlockedLocations(SCENARIOS, world.completed);
  return { ref, world };
};

const catalogue = (world) => ({
  money: world.meters.money,
  open: world.unlockedLocations.includes(SHOP_LOCATION),
  items: UPGRADE_CATALOGUE.map(({ clearsFlags, ...item }) => ({
    ...item,
    owned: world.upgrades.includes(item.id),
    affordable: world.meters.money >= item.price,
    effects: effectsOf(item.id),
  })),
});

// GET /api/shop
const getShop = (uid) => db.runTransaction(async (tx) => catalogue((await readWorld(tx, uid)).world));

// POST /api/shop/buy { upgradeId }
const buy = (uid, upgradeId) =>
  db.runTransaction(async (tx) => {
    const { ref, world } = await readWorld(tx, uid);
    const out = purchase(world, upgradeId);
    if (out.error) throw httpError(out.status, out.error);
    tx.update(ref, { worldState: out.world });
    // One row per purchase, for the admin analytics' date range.
    tx.set(db.collection("purchases").doc(), { uid, upgradeId, price: UPGRADE_BY_ID[upgradeId].price, at: Timestamp.now() });
    return { bought: upgradeId, clearedFlags: out.clearedFlags, meters: out.world.meters, ...catalogue(out.world) };
  });

module.exports = { purchase, effectsOf, getShop, buy, SHOP_LOCATION };
