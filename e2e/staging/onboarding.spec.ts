import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";

let target: { appOrigin: string };
test.beforeAll(() => {
  try {
    target = JSON.parse(execFileSync(process.execPath, ["scripts/staging-preflight.mjs"], {
      encoding: "utf8", timeout: 45000, stdio: ["ignore", "pipe", "pipe"],
    }));
  } catch { throw new Error("Staging preflight blocked. No authenticated test writes are permitted."); }
});

test("staging temporary-password session cannot bypass onboarding, including a second tab", async ({ browser }) => {
  // This runs before browser navigation or any write. No production fallback.
  const email = process.env.ZEVANTAA_STAGING_CLIENT_EMAIL;
  const temporary = process.env.ZEVANTAA_STAGING_TEMP_PASSWORD;
  const permanent = process.env.ZEVANTAA_STAGING_NEW_PASSWORD;
  if (!email || !temporary || !permanent || temporary === permanent) throw new Error("A fresh fictional staging client's credentials are required.");
  if (!/^(?:zevantaa-e2e-[^@]+|[^@]+\+zevantaa-e2e-[^@]+)@/i.test(email)) throw new Error("Use an explicitly named zevantaa-e2e test mailbox; ordinary accounts are forbidden.");
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    await page.goto(`${target.appOrigin}/login?portal=client`);
    // Mask credential entry errors: never forward Playwright's fill call log.
    try {
      await page.getByLabel("Email address", { exact: true }).fill(email);
      await page.getByLabel("Password", { exact: true }).fill(temporary);
      await page.locator('button[type="submit"]').click();
    } catch { throw new Error("Staging credential entry failed (details withheld)."); }
    await expect(page).toHaveURL(/\/change-password/);
    const second = await context.newPage();
    await second.goto(`${target.appOrigin}/client/documents`);
    await expect(second).toHaveURL(/\/change-password/);
    try {
      await page.getByLabel("New private password", { exact: true }).fill(permanent);
      await page.getByLabel("Confirm new password", { exact: true }).fill(permanent);
      await page.getByRole("button", { name: "Replace temporary password" }).click();
    } catch { throw new Error("Staging password transition failed (details withheld)."); }
    await expect(page).toHaveURL(/\/client\/onboarding/, { timeout: 30000 });
    await second.goto(`${target.appOrigin}/client/ats`);
    await expect(second).toHaveURL(/\/client\/onboarding/);
    await page.reload();
    await expect(page.getByRole("heading", { name: "Your professional profile starts here" })).toBeVisible();
    await page.screenshot({ path: "output/staging-e2e/onboarding-after-password.png", fullPage: true });
  } finally { await context.close(); }
});
