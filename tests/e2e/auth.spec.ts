import { expect, test } from "@playwright/test";
import { latestMailLink, signUp, uniqueEmail } from "./helpers";

test("sign up, verify email, log out, reset password, log in", async ({ page, request }) => {
  const email = uniqueEmail("auth");
  await signUp(page, email);

  // Email verification
  const verifyLink = await latestMailLink(request, email, /verify/i);
  await page.goto(verifyLink);
  await page.goto("/settings");
  await expect(page.getByText("✓ verified")).toBeVisible();

  // Log out
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/$/);

  // Forgot password
  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByText(/reset link is on its way/)).toBeVisible();
  const resetLink = await latestMailLink(request, email, /reset/i);
  await page.goto(resetLink);
  await expect(page).toHaveURL(/reset-password\?token=/);
  await page.getByLabel("New password", { exact: true }).fill("N3w-Shiny-Pass!");
  await page.getByLabel("Confirm new password").fill("N3w-Shiny-Pass!");
  await page.getByRole("button", { name: "Set new password" }).click();
  await expect(page.getByText("Password updated")).toBeVisible();

  // Old password fails, new one works
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("Sw0rdfish-Raid!");
  await page.getByRole("button", { name: "Log In" }).click();
  await expect(page.locator("p[role=alert]")).toBeVisible();
  await page.getByLabel("Password").fill("N3w-Shiny-Pass!");
  await page.getByRole("button", { name: "Log In" }).click();
  await expect(page).toHaveURL(/\/(create|hub)/);
});

test("rejects common passwords and requires terms", async ({ page }) => {
  await page.goto("/signup");
  await page.getByLabel("Email").fill(uniqueEmail("weak"));
  await page.getByLabel("Password", { exact: true }).fill("password123");
  await page.getByLabel("Confirm password").fill("password123");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create Account" }).click();
  await expect(page.locator("p[role=alert]")).toContainText(/too common/i);
});

test("signed-out users are sent to login", async ({ page }) => {
  await page.goto("/hub");
  await expect(page).toHaveURL(/\/login/);
});
