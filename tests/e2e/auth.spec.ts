import { expect, test } from "@playwright/test";
import { signUp } from "./helpers";

test("name login: new hero, remembered on the device, same name on another device = same account", async ({ page, browser }) => {
  const name = await signUp(page, "auth");

  // Settings shows the name, no email/password sections
  await page.goto("/settings");
  await expect(page.getByText(`Playing as ${name}`)).toBeVisible();
  await expect(page.getByText("Change Password")).toHaveCount(0);

  // Log out: the name is remembered on this device
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/login");
  await page.getByRole("button", { name: `▶ Continue as ${name}` }).click();
  await expect(page).toHaveURL(/\/(create|hub)/);

  // Another device: typing the same name (different case/spacing) opens the same account
  const other = await browser.newContext();
  const p2 = await other.newPage();
  await p2.goto("/login");
  await p2.getByLabel("Your name").fill(`  ${name.toUpperCase()} `);
  await p2.getByRole("button", { name: "Play", exact: true }).click();
  await expect(p2).toHaveURL(/\/(create|hub)/);
  await p2.goto("/settings");
  await expect(p2.getByText(`Playing as ${name}`)).toBeVisible();
  await other.close();
});

test("rejects names that are too short", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Your name").fill("!");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(page.locator("p[role=alert]")).toContainText(/at least 3/i);
});

test("signed-out users are sent to login", async ({ page }) => {
  await page.goto("/hub");
  await expect(page).toHaveURL(/\/login/);
});
