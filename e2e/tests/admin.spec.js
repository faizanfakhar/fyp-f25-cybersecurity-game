// An admin reviews an AI-generated draft variant and approves it.
// The draft is seeded (the AI service is not part of the e2e run);
// approval goes through the real admin UI and the server's checks.
const { test, expect } = require("@playwright/test");
const { Timestamp } = require("firebase-admin/firestore");
const { db, createAccount, login } = require("./helpers");

test("admin approves a draft variant", async ({ page }) => {
  const admin = await createAccount({ tag: "admin", role: "admin" });
  const ref = db.collection("scenarioPool").doc();
  await ref.set({
    scenarioId: "home-parcel-smish",
    vars: { sender: "TezDak PK", fee: "175", domain: "tezdak-redelivery.top", courier: "TezDak" },
    status: "draft",
    provider: "e2e",
    model: "seeded",
    promptVersion: "variants.v1",
    createdAt: Timestamp.now(),
    createdBy: "e2e",
  });

  await login(page, admin);
  await expect(page).toHaveURL(/\/admin$/);
  await page.getByRole("button", { name: "Scenarios" }).click();

  const entry = page.locator("li, article, section").filter({ hasText: "tezdak-redelivery.top" }).first();
  await expect(entry).toBeVisible();
  await entry.getByRole("button", { name: "Approve" }).click();

  await expect.poll(async () => (await ref.get()).data().status).toBe("approved");
  const audit = await db.collection("adminAuditLogs").where("target", "==", `scenarioPool/${ref.id}`).get();
  expect(audit.docs.map((d) => d.data().action)).toContain("pool.approve");
});
