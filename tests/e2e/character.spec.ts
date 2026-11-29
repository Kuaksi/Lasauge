import { expect, test } from "@playwright/test";
import { signUp, uniqueEmail } from "./helpers";

test("create a character through all 4 steps and land in the hub", async ({ page }) => {
  await signUp(page, uniqueEmail("char"));
  await page.getByRole("radio", { name: /Shaman/ }).click();
  await expect(page.getByText("Chain Lightning", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /Next: Look/ }).click();
  await page.getByRole("button", { name: "Next Hair" }).click();
  await page.getByRole("radio", { name: "Crimson" }).first().click();
  await page.getByRole("button", { name: "Randomize" }).click();
  await page.getByRole("button", { name: /Next: Name/ }).click();

  await page.getByLabel("Hero name").fill("x!");
  await expect(page.locator("#name-status")).toContainText(/letters|least/i);
  const name = `Hero${Date.now().toString().slice(-8)}`;
  await page.getByLabel("Hero name").fill(name);
  await expect(page.locator("#name-status")).toContainText("Available");
  await page.getByRole("button", { name: /Next: Begin/ }).click();
  await page.getByRole("button", { name: "Begin Your Legend" }).click();
  await expect(page).toHaveURL(/\/hub/);
  await expect(page.getByText(name).first()).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
});

test("character names are unique (case-insensitive)", async ({ page, browser }) => {
  const name = `Uniq${Date.now().toString().slice(-8)}`;
  await signUp(page, uniqueEmail("u1"));
  await page.getByRole("button", { name: /Next: Look/ }).click();
  await page.getByRole("button", { name: /Next: Name/ }).click();
  await page.getByLabel("Hero name").fill(name);
  await expect(page.locator("#name-status")).toContainText("Available");
  await page.getByRole("button", { name: /Next: Begin/ }).click();
  await page.getByRole("button", { name: "Begin Your Legend" }).click();
  await expect(page).toHaveURL(/\/hub/);

  const ctx = await browser.newContext();
  const p2 = await ctx.newPage();
  await signUp(p2, uniqueEmail("u2"));
  await p2.getByRole("button", { name: /Next: Look/ }).click();
  await p2.getByRole("button", { name: /Next: Name/ }).click();
  await p2.getByLabel("Hero name").fill(name.toLowerCase());
  await expect(p2.locator("#name-status")).toContainText("taken");
  await ctx.close();
});
