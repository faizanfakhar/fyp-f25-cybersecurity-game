// Register a new player through the form, sign out, and sign back in.
const { test, expect } = require("@playwright/test");
const { db, uniqueEmail, PASSWORD } = require("./helpers");

test("register, sign out and log in again", async ({ page }) => {
  const email = uniqueEmail("register");

  await page.goto("/register");
  await page.getByPlaceholder("Enter your full name").fill("Ayesha Tester");
  await page.getByPlaceholder("email@example.com").fill(email);
  const passwords = page.getByPlaceholder("••••••••");
  await passwords.nth(0).fill(PASSWORD);
  await passwords.nth(1).fill(PASSWORD);
  await page.getByRole("button", { name: "Create Account" }).click();

  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText("Enter CyberCity")).toBeVisible();

  // The profile was written by the client and accepted by the Firestore rules.
  const snap = await db.collection("users").where("email", "==", email).get();
  expect(snap.size).toBe(1);
  expect(snap.docs[0].data()).toMatchObject({ role: "player", totalScore: 0, level: 1 });

  await page.getByRole("button", { name: "Sign Out" }).click();
  await expect(page).toHaveURL(/\/login$/);

  await page.getByPlaceholder("you@example.com").fill(email);
  await page.getByPlaceholder("••••••••").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("a new player sees the study consent before the city, and can decline", async ({ page }) => {
  const { createAccount, login } = require("./helpers");
  const account = await createAccount({ tag: "consent", declineStudy: false });
  await login(page, account);
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto("/play");
  await expect(page).toHaveURL(/\/study$/);
  await expect(page.getByRole("heading", { name: "Help us measure what CyberCity teaches" })).toBeVisible();
  await page.getByRole("button", { name: "No thanks, just play" }).click();
  await expect(page).toHaveURL(/\/play$/);

  const doc = await db.collection("studyResults").doc(account.uid).get();
  expect(doc.data().consent.agreed).toBe(false);
});
