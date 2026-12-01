import { expect, test } from "@playwright/test";
import { signUp, uniqueEmail, uniqueName } from "./helpers";

test("create a character (named after the login name) and land in the hub", async ({ page }) => {
  const name = await signUp(page);
  await page.getByRole("radio", { name: /Shaman/ }).click();
  await expect(page.getByText("Chain Lightning", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /Next: Look/ }).click();
  await page.getByRole("button", { name: "Next Hair" }).click();
  await page.getByRole("radio", { name: "Crimson" }).first().click();
  await page.getByRole("button", { name: "Randomize" }).click();
  // no Name step: the login name is the hero name
  await page.getByRole("button", { name: /Next: Begin/ }).click();
  await expect(page.getByText("(your login name)")).toBeVisible();
  await page.getByRole("button", { name: "Begin Your Legend" }).click();
  await expect(page).toHaveURL(/\/hub/);
  await expect(page.getByText(name).first()).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
});

test("a new login name can't take an existing hero's name", async ({ page, playwright }) => {
  // an old-style email account owns a hero called `name`
  const name = uniqueName("Uniq");
  const api = await playwright.request.newContext({ baseURL: test.info().project.use.baseURL });
  const signup = await api.post("/api/auth/sign-up/email", { data: { email: uniqueEmail("old"), password: "Sw0rdfish-Raid!", name: "old", acceptTerms: true } });
  expect(signup.ok()).toBeTruthy();
  const hero = await api.post("/api/character", { data: { name, cls: "warrior", appearance: { race: "human", bodyType: 0, skinTone: 1, face: 0, hairStyle: 0, hairColor: 1, eyeColor: 0 } } });
  expect(hero.status(), await hero.text()).toBe(201);
  await api.dispose();

  await page.goto("/login");
  await page.getByLabel("Your name").fill(name.toLowerCase());
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(page.locator("p[role=alert]")).toContainText(/already has that name/);
});

test("the Creator race is hidden and can't be picked by anyone", async ({ page }) => {
  await signUp(page);
  await page.getByRole("button", { name: /Next: Look/ }).click();
  await expect(page.getByText("Creator", { exact: true })).toHaveCount(0);
  const res = await page.request.post("/api/character", { data: { name: "x", cls: "warrior", appearance: { race: "creator", bodyType: 0, skinTone: 14, face: 0, hairStyle: 0, hairColor: 1, eyeColor: 0 } } });
  expect(res.status()).toBe(400);
});
