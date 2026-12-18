// ============================================================
// visual.spec.js — screenshots of the app shell, the street and
// every interior from fixed camera shots, for before/after visual
// comparisons. Skipped unless SHOTS names an output folder:
//
//   SHOTS=../docs/img/visual/after npm test -- visual
//   SHOTS_ONLY=street,HomeScene   only these parts (street, ui, or scene keys)
//   SHOTS_QUALITY=phone           graphics preset (default high)
//
// Uses the dev build's game handle to switch scenes and to hold
// the camera on a shot (the same focus() investigations use).
// ============================================================

const path = require("node:path");
const { test, expect } = require("@playwright/test");
const { db, createAccount, login, openCity } = require("./helpers");
const { SCENARIOS } = require("../../server/content/scenarios");
const { demoWorld } = require("../../server/services/demoWorld");

const OUT = process.env.SHOTS;
const QUALITY = process.env.SHOTS_QUALITY ?? "high"; // phone | low | medium | high
const ONLY = process.env.SHOTS_ONLY ? new Set(process.env.SHOTS_ONLY.split(",")) : null;
const want = (part) => !ONLY || ONLY.has(part);
test.skip(!OUT, "set SHOTS=<folder> to take screenshots");
test.setTimeout(900_000);

// [name, camera position, look-at]: street shots in world metres.
const STREET_SHOTS = [
  ["street-home", [-60, 2.4, 1.5], [-70, 3.5, 13]],
  ["street-eye", [-84, 1.7, 8.6], [-40, 1.6, 7.6]],
  ["street-long", [-98, 7, 0], [0, 3, 0]],
  ["street-bank-atm", [27, 2.4, -4], [18, 1.6, -13]],
  ["street-cafe", [-36, 2.6, -2], [-47, 2, -12]],
  ["street-office-hospital", [30, 4, 4], [62, 10, -18]],
  ["street-plant", [86, 4, -2], [100, 6, 20]],
  ["street-aerial", [-20, 45, 45], [10, 0, 0]],
];
const INTERIORS = ["HomeScene", "MailCentreScene", "BankScene", "OfficeScene", "HospitalScene", "PowerPlantScene"];

async function shot(page, name) {
  await page.waitForTimeout(1500); // let the camera settle and a few frames render
  await page.screenshot({ path: path.join(OUT, `${name}.jpg`), type: "jpeg", quality: 85 });
}

/** Hold the active scene's camera at pos looking at look (instant). */
async function frame(page, sceneKey, pos, look) {
  await page.evaluate(
    ([key, p, l]) => {
      const s = window.__cybercityGame.scene.getScene(key);
      const a = s.third.camera.position.clone().set(...p);
      const b = a.clone().set(...l);
      s.followCam.focus(a, b, { rate: 1000 });
    },
    [sceneKey, pos, look],
  );
}

async function goTo(page, from, to) {
  await page.evaluate(([f, t]) => window.__cybercityGame.scene.getScene(f).goTo(t), [from, to]);
  await page.waitForFunction((t) => window.__cybercityGame?.scene.isActive(t) && window.__cybercityGame.scene.getScene(t).player, to, { timeout: 120_000 });
  await page.waitForTimeout(2500); // fade in
}

test("screenshots: app shell, street and interiors", async ({ page }) => {
  const account = await createAccount({ tag: "shots" });
  // Every location open, Power Plant unplayed: no "locked" arming errors.
  await db.collection("users").doc(account.uid).set({ worldState: demoWorld(SCENARIOS, "plant") }, { merge: true });
  await page.addInitScript((quality) => {
    window.localStorage.setItem("cybercity-settings", JSON.stringify({ state: { quality }, version: 2 }));
  }, QUALITY);
  await page.goto("/login");
  if (want("ui")) await shot(page, "ui-login");
  await login(page, account);
  if (want("ui")) await shot(page, "ui-dashboard");

  await openCity(page, account.uid);
  await page.waitForFunction(() => window.__cybercityGame?.scene.getScene("CityScene")?.player);
  await page.waitForTimeout(3000);
  await shot(page, "ui-hud-street"); // the normal follow camera behind the player
  if (process.env.SHOTS_DEBUG) {
    console.log("DEBUG", await page.evaluate(() => {
      const s = window.__cybercityGame.scene.getScene("CityScene");
      const p = s.player.body?.position ?? s.player.object?.position ?? s.player.position;
      const c = s.third.camera.position;
      return JSON.stringify({ p: p && [p.x, p.y, p.z], c: [c.x, c.y, c.z], keys: Object.keys(s.player) });
    }));
  }
  for (const [name, pos, look] of want("street") ? STREET_SHOTS : []) {
    await frame(page, "CityScene", pos, look);
    await shot(page, name);
  }

  let from = "CityScene";
  for (const key of INTERIORS.filter(want)) {
    await goTo(page, from, key);
    from = key;
    await shot(page, `interior-${key}-player`);
    const { w, d, h } = await page.evaluate((k) => window.__cybercityGame.scene.getScene(k).layout.size, key);
    // From the door corner, high, looking at the far corner; then from the back.
    await frame(page, key, [w / 2 - 0.8, h - 0.4, d / 2 - 0.8], [-w / 4, 0.6, -d / 4]);
    await shot(page, `interior-${key}-wide`);
    await frame(page, key, [-w / 2 + 0.8, h - 0.5, -d / 2 + 0.8], [w / 4, 0.8, d / 4]);
    await shot(page, `interior-${key}-back`);
  }

  if (!want("ui")) return;
  // The phone overlay over the last interior.
  await page.evaluate((k) => window.__cybercityGame.scene.getScene(k).followCam.release(), from);
  await page.getByRole("button", { name: /^Phone/ }).click();
  await expect(page.getByRole("button", { name: /Messages/ })).toBeVisible();
  await shot(page, "ui-phone");
  expect(await db.collection("users").doc(account.uid).get()).toBeTruthy();
});
