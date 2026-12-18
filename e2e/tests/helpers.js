// ============================================================
// helpers.js — seed the emulators and drive the app's screens.
// Seeding uses the Admin SDK against the emulators (never a real
// project): accounts, profiles, a declined study consent, pool
// drafts. The game is driven through its real UI, except that the
// test enters Home with the dev build's game handle instead of
// walking down the street.
// ============================================================

process.env.FIRESTORE_EMULATOR_HOST ??= "127.0.0.1:8080";
process.env.FIREBASE_AUTH_EMULATOR_HOST ??= "127.0.0.1:9099";

const { initializeApp, getApps } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore, Timestamp } = require("firebase-admin/firestore");
const { expect } = require("@playwright/test");
const { PROJECT_ID, PASSWORD } = require("./env");

if (!getApps().length) initializeApp({ projectId: PROJECT_ID });
const auth = getAuth();
const db = getFirestore();

let n = 0;
const uniqueEmail = (tag) => `${tag}-${Date.now()}-${(n += 1)}@e2e.test`;

/** A signed-up player (or admin) with a profile, as registration would make it. */
async function createAccount({ tag = "player", role = "player", declineStudy = true } = {}) {
  const email = uniqueEmail(tag);
  const user = await auth.createUser({ email, password: PASSWORD, displayName: `E2E ${tag}` });
  await db.collection("users").doc(user.uid).set({
    uid: user.uid,
    displayName: `E2E ${tag}`,
    email,
    role,
    createdAt: Timestamp.now(),
    totalScore: 0,
    missionsCompleted: 0,
    level: 1,
    isActive: true,
  });
  if (role === "admin") await auth.setCustomUserClaims(user.uid, { admin: true });
  if (declineStudy) await db.collection("studyResults").doc(user.uid).set({ uid: user.uid, consent: { agreed: false, at: Timestamp.now(), version: "e2e" }, withdrawn: false });
  return { uid: user.uid, email, password: PASSWORD };
}

async function login(page, { email, password }) {
  await page.goto("/login");
  await page.getByPlaceholder("you@example.com").fill(email);
  await page.getByPlaceholder("••••••••").fill(password);
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
  // Wait for the redirect: going to another page before it would race the sign-in.
  await page.waitForURL(/\/(dashboard|admin)$/);
}

/** Open /play as a returning player (no intro), touch mode so no pointer lock is needed. */
async function openCity(page, uid) {
  await page.addInitScript((key) => window.localStorage.setItem(key, "skipped"), `cybercity.tutorial.v1:${uid}`);
  await page.goto("/play?touch=1");
  await page.getByRole("button", { name: "Tap to play" }).click({ timeout: 120_000 });
  await expect(page.getByRole("meter", { name: "Security Health" })).toBeVisible();
}

/** Walk-free entry to Home through the dev build's game handle (same path as a door pad). */
async function enterHome(page) {
  await page.waitForFunction(() => window.__cybercityGame?.scene.isActive("CityScene"));
  await page.evaluate(() => window.__cybercityGame.scene.getScene("CityScene").goTo("HomeScene"));
  await expect(page.getByText("Home", { exact: true })).toBeVisible({ timeout: 60_000 });
}

/** Wait for the courier SMS (#2), then open it from the phone. */
async function openParcelSms(page) {
  const phone = page.getByRole("button", { name: /^Phone \(.+\), 1 unread/ });
  await expect(phone).toBeVisible({ timeout: 60_000 });
  await phone.click();
  await page.getByRole("button", { name: /Messages/ }).click();
  await page.getByRole("button", { name: "Open message" }).click();
  await expect(page.getByText("What do you do with this message?")).toBeVisible();
}

const pickAndConfirm = async (page, options) => {
  for (const text of options) await page.getByRole("checkbox", { name: text }).click();
  await page.getByRole("button", { name: "Confirm" }).click();
};

module.exports = { auth, db, createAccount, login, openCity, enterHome, openParcelSms, pickAndConfirm, uniqueEmail, PASSWORD };
