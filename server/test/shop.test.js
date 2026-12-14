const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { db, store } = require("./helpers/fakeFirestore");

require.cache[path.resolve(__dirname, "../services/firebaseAdmin.js")] = {
  exports: { db },
};
const shop = require("../services/shopService");
const { SCENARIOS } = require("../content/scenarios");
const { defaultWorldState } = require("../services/encounterRules");

const UID = "u1";
const upToMail = SCENARIOS.filter((s) => ["home", "street", "mail"].includes(s.location)).map((s) => s.id);
const world = (extra = {}) => ({ ...defaultWorldState(), unlockedLocations: ["home", "street", "mail", "bank"], ...extra });

test.beforeEach(() => store.clear());

test("purchase checks the item, the shop, ownership and the balance", () => {
  assert.equal(shop.purchase(world(), "jetpack").status, 404);
  assert.equal(shop.purchase(world({ unlockedLocations: ["home", "street"] }), "vpn").status, 403);
  assert.equal(shop.purchase(world({ upgrades: ["vpn"] }), "vpn").status, 409);
  assert.equal(shop.purchase(world({ meters: { security: 100, money: 1000, privacy: 100 } }), "vpn").status, 409);
  const ok = shop.purchase(world(), "vpn");
  assert.equal(ok.world.meters.money, 50000 - 2500);
  assert.deepEqual(ok.world.upgrades, ["vpn"]);
});

test("a password manager clears the weak-password flag", () => {
  const out = shop.purchase(world({ flags: ["weak-password", "leaked-email"] }), "password-manager");
  assert.deepEqual(out.world.flags, ["leaked-email"]);
  assert.deepEqual(out.clearedFlags, ["weak-password"]);
});

test("every upgrade changes at least one scenario, and the shop lists how", () => {
  for (const id of ["password-manager", "vpn", "security-key", "antivirus"]) {
    assert.ok(shop.effectsOf(id).length > 0, id);
  }
  assert.deepEqual(shop.effectsOf("security-key").find((e) => e.scenarioId === "bank-mfa-fatigue").damage, 0);
});

test("buying is written server-side and only once", async () => {
  store.set(`users/${UID}`, { worldState: { completed: upToMail } });
  const out = await shop.buy(UID, "security-key");
  assert.equal(out.money, 44000);
  assert.equal(out.items.find((i) => i.id === "security-key").owned, true);
  assert.deepEqual(store.get(`users/${UID}`).worldState.upgrades, ["security-key"]);
  await assert.rejects(shop.buy(UID, "security-key"), { status: 409 });
  // A player who hasn't reached SecureBank can see the shop but not buy.
  store.set(`users/${UID}`, { worldState: {} });
  assert.equal((await shop.getShop(UID)).open, false);
  await assert.rejects(shop.buy(UID, "vpn"), { status: 403 });
});
