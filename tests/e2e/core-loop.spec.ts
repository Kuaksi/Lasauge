import { expect, test } from "@playwright/test";
import { signUp } from "./helpers";

test.setTimeout(180_000);

test("core loop: sign up → create hero → daily quest hits the raid boss → wardrobe → change look", async ({ page }) => {
  await signUp(page);

  // character
  await page.goto("/create");
  await page.getByRole("radio", { name: /Warrior/ }).click();
  await page.getByRole("button", { name: /Next: Look/ }).click();
  await page.getByRole("button", { name: /Next: Begin/ }).click();
  await page.getByRole("button", { name: "Begin Your Legend" }).click();
  await expect(page).toHaveURL(/\/hub/);

  // daily trivia (answers may be right or wrong; both paths must work)
  await page.goto("/quest");
  await page.getByRole("button", { name: /Start Daily Quest|Continue/ }).click();
  // 7 questions (a day's set created before the switch to 7 may have fewer — stop at the results)
  for (let i = 0; i < 7; i++) {
    const input = page.getByLabel("Your answer");
    const drops = page.getByRole("heading", { name: /^Results/ });
    await expect(input.or(drops)).toBeVisible({ timeout: 15_000 });
    if (await drops.isVisible().catch(() => false)) break;
    await input.fill(i % 2 ? "France" : "zzzz not an answer");
    await input.press("Enter");
    const next = page.getByRole("button", { name: /Next Question|See Results/ });
    // a wrong guess keeps the question open ("try again"); give up with Skip
    const retry = page.locator("p[role=alert]");
    await expect(next.or(retry)).toBeVisible({ timeout: 15_000 });
    if (await retry.isVisible().catch(() => false)) await page.getByRole("button", { name: /Skip/ }).click();
    await expect(next).toBeEnabled({ timeout: 15_000 });
    await next.click();
  }
  await expect(page.getByRole("heading", { name: /^Results/ })).toBeVisible();
  await expect(page.getByText(/LASAUGE —/)).toBeVisible();

  // finishing the quest gives a daily reward
  await expect(page.getByText("🎁 Daily reward!").first()).toBeVisible();

  // the raid page shows the one boss everyone is hitting
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: /Raid/ }).click();
  await expect(page).toHaveURL(/\/raid/);
  await expect(page.getByRole("meter", { name: "Boss HP" }).first()).toBeVisible();
  await expect(page.getByText(/Damage per right answer/)).toBeVisible();

  // wardrobe: every hero owns every gift set and the Mythics; put a whole set on, then one piece by slot
  await page.goto("/hero");
  await expect(page.getByRole("region", { name: /Wardrobe · \d+/ })).toBeVisible();
  const zelda = page.getByRole("region", { name: "Zelda" });
  await zelda.getByRole("button", { name: "Wear set" }).click();
  await expect(zelda.getByRole("button", { name: /Wearing/ })).toBeVisible();
  await page.getByRole("tab", { name: /By slot/ }).click();
  await page.getByRole("tab", { name: /Helmet/ }).click();
  const helmet = page.locator("ul button[aria-pressed=false]").first();
  const name = (await helmet.locator("span").first().textContent())!;
  await helmet.click();
  await expect(page.locator("ul button", { hasText: name }).first()).toHaveAttribute("aria-pressed", "true");

  // change class and race any time
  await page.getByRole("link", { name: /Change race, class/ }).click();
  await page.getByRole("radio", { name: /Wizard/ }).click();
  await page.getByRole("button", { name: /Next: Look/ }).click();
  await page.getByRole("radio", { name: /Orc/ }).click();
  await page.getByRole("button", { name: /Next: Save/ }).click();
  await page.getByRole("button", { name: "Save My Look" }).click();
  await expect(page).toHaveURL(/\/hero$/);
  await expect(page.getByText(/Orc · .* Wizard/)).toBeVisible();
});
