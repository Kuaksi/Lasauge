import { expect, test } from "@playwright/test";
import { signUp } from "./helpers";

test("town: run around, tap a building to walk there and go in, come back out at its door", async ({ page }) => {
  await signUp(page);
  await page.getByRole("button", { name: /Next: Look/ }).click();
  await page.getByRole("button", { name: /Next: Begin/ }).click();
  await page.getByRole("button", { name: "Begin Your Legend" }).click();
  await expect(page).toHaveURL(/\/hub/);
  const world = page.locator("div.will-change-transform");
  await expect(world).toBeVisible();

  // keyboard: run left for a moment, the map scrolls
  const before = await world.evaluate((el) => el.style.transform);
  await page.keyboard.down("ArrowLeft");
  await page.waitForTimeout(600);
  await page.keyboard.up("ArrowLeft");
  await expect.poll(() => world.evaluate((el) => el.style.transform)).not.toBe(before);

  // tap the Hall of Fame: the hero walks to its door and goes in
  // (the building may be off-screen, so send the tap straight to the map)
  await world.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const T = r.width / 64;
    el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, clientX: r.left + 25.5 * T, clientY: r.top + 22 * T }));
  });
  await expect(page).toHaveURL(/\/ranks/, { timeout: 15_000 });

  // back in town, standing at the door: the Enter button is offered
  await page.goBack();
  await expect(page.getByRole("button", { name: /Enter Hall of Fame/ })).toBeVisible({ timeout: 10_000 });
});

test("town: the leaderboard's top 10 walk around and can be tapped", async ({ page }) => {
  await signUp(page);
  await page.getByRole("button", { name: /Next: Look/ }).click();
  await page.getByRole("button", { name: /Next: Begin/ }).click();
  await page.getByRole("button", { name: "Begin Your Legend" }).click();
  await expect(page).toHaveURL(/\/hub/);
  const { folk } = (await (await page.request.get("/api/town/folk")).json()) as { folk: { name: string; rank: number }[] };
  expect(folk.length).toBeLessThanOrEqual(10);
  const walkers = page.locator('button[aria-label^="#"]');
  await expect(walkers).toHaveCount(folk.length);
  if (!folk.length) return;
  await walkers.first().evaluate((el) => (el as HTMLElement).click());
  await expect(page.getByRole("link", { name: "View profile" })).toBeVisible();
  await expect(page.getByText(`#${folk[0].rank} on the all-time board`)).toBeVisible();
});
