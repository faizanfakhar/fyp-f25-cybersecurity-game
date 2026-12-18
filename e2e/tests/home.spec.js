// The first Home attack a new player meets (#2, "The parcel that
// never was": a courier SMS), played to both outcomes through the
// phone and the decision panel. The server judges the answer.
const { test, expect } = require("@playwright/test");
const { db, createAccount, login, openCity, enterHome, openParcelSms, pickAndConfirm } = require("./helpers");

const lastEncounter = async (uid) => {
  const snap = await db.collection("encounters").where("uid", "==", uid).get();
  return snap.docs.map((d) => d.data()).find((e) => e.status === "done");
};

test("blocking the smishing SMS: safe actions only", async ({ page }) => {
  const account = await createAccount({ tag: "blocked" });
  await login(page, account);
  await openCity(page, account.uid);
  await enterHome(page);
  await openParcelSms(page);

  await pickAndConfirm(page, ["Check where the link really goes, without tapping it", "Report it as spam and block the sender"]);
  await expect(page.getByText("Attack blocked")).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();

  const encounter = await lastEncounter(account.uid);
  expect(encounter.scenarioId).toBe("home-parcel-smish");
  expect(encounter.result.outcome).toBe("blocked");
  const user = (await db.collection("users").doc(account.uid).get()).data();
  expect(user.worldState.completed).toContain("home-parcel-smish");
  expect(user.totalScore).toBeGreaterThan(0);
});

test("falling for the smishing SMS: paying the fee is a breach", async ({ page }) => {
  const account = await createAccount({ tag: "breach" });
  await login(page, account);
  await openCity(page, account.uid);
  await enterHome(page);
  await openParcelSms(page);

  await pickAndConfirm(page, ["Tap the link and pay, it is only a small fee"]);
  await expect(page.getByText("Breach", { exact: true })).toBeVisible();
  await expect(page.getByText(/Never pay from an SMS link/)).toBeVisible(); // the debrief's action

  const encounter = await lastEncounter(account.uid);
  expect(encounter.result.outcome).toBe("breach");
  const user = (await db.collection("users").doc(account.uid).get()).data();
  expect(user.worldState.meters.money).toBeLessThan(50000);
  expect(user.worldState.flags).toContain("leaked-card");
});
