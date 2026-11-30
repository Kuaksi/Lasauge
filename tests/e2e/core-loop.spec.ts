import { expect, test } from "@playwright/test";
import { latestMailLink, signUp, uniqueEmail } from "./helpers";

test.setTimeout(180_000);

test("core loop: sign up → create hero → daily trivia → equip gear → boss stage fight", async ({ page, request }) => {
  const email = uniqueEmail("loop");
  await signUp(page, email);
  await page.goto(await latestMailLink(request, email, /verify/i));

  // character
  await page.goto("/create");
  await page.getByRole("radio", { name: /Warrior/ }).click();
  await page.getByRole("button", { name: /Next: Look/ }).click();
  await page.getByRole("button", { name: /Next: Name/ }).click();
  await page.getByLabel("Hero name").fill(`Loop${Date.now().toString().slice(-8)}`);
  await expect(page.locator("#name-status")).toContainText("Available");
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
    if (await page.getByRole("dialog").isVisible().catch(() => false)) await page.getByRole("button", { name: "Equip" }).click();
    await next.click();
  }
  await expect(page.getByRole("heading", { name: /^Results/ })).toBeVisible();
  await expect(page.getByText(/LASAUGE —/)).toBeVisible();

  // bag: equip whatever is there
  await page.goto("/bag");
  await expect(page.getByText(/^Bag/)).toBeVisible();
  const bagItem = page.locator("ul li button").first();
  if (await bagItem.isVisible().catch(() => false)) {
    await bagItem.click();
    const equip = page.getByRole("button", { name: "Equip" });
    if (await equip.isEnabled().catch(() => false)) await equip.click();
  }

  // battle stage 1 and see a verified result
  await page.goto("/battle");
  await page.getByRole("link", { name: /^Green Slime/ }).click();
  await expect(page).toHaveURL(/\/battle\/1/);
  for (let i = 0; i < 120; i++) {
    await page.keyboard.press(["KeyA", "Digit1", "Digit2", "KeyD", "Digit3"][i % 5]);
    if (await page.getByText(/VICTORY!|DEFEAT/).isVisible().catch(() => false)) break;
    await page.waitForTimeout(400);
  }
  await expect(page.getByText(/VICTORY!|DEFEAT/)).toBeVisible({ timeout: 30_000 });
});
