import { expect, test, type Browser, type Page } from "@playwright/test";
import { signUp, uniqueEmail } from "./helpers";

test.setTimeout(240_000);

async function newHero(browser: Browser, cls: RegExp, name: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await signUp(page, uniqueEmail(name.toLowerCase()));
  await page.goto("/create");
  await page.getByRole("radio", { name: cls }).click();
  await page.getByRole("button", { name: /Next: Look/ }).click();
  await page.getByRole("button", { name: /Next: Name/ }).click();
  await page.getByLabel("Hero name").fill(name);
  await expect(page.locator("#name-status")).toContainText("Available");
  await page.getByRole("button", { name: /Next: Begin/ }).click();
  await page.getByRole("button", { name: "Begin Your Legend" }).click();
  await expect(page).toHaveURL(/\/hub/);
  return page;
}

/** Play a turn-based fight on screen until it ends (any of the end texts). */
async function playFight(page: Page, end: RegExp) {
  await expect(page.getByRole("button", { name: /Attack/ })).toBeEnabled({ timeout: 30_000 });
  for (let i = 0; i < 80; i++) {
    if (await page.getByText(end).count()) break;
    const attack = page.getByRole("button", { name: /Attack/ });
    if (await attack.isEnabled().catch(() => false)) await attack.click().catch(() => {});
    await page.waitForTimeout(400);
  }
  await expect(page.getByText(end)).toBeVisible({ timeout: 30_000 });
}

test("weekly raid: support skill, a raid fight hits the shared HP", async ({ browser }) => {
  const page = await newHero(browser, /Warrior/, `Raid${Date.now().toString().slice(-7)}`);
  await page.goto("/raid");
  const bar = page.getByRole("progressbar", { name: /shared health/ });
  await expect(bar).toBeVisible({ timeout: 60_000 });
  const before = Number(await bar.getAttribute("aria-valuenow"));
  await page.getByRole("button", { name: /Rallying Banner/ }).click();
  await expect(page.getByText(/Rallying Banner ·/)).toBeVisible();
  await page.getByRole("button", { name: /Fight \(3\/3\)/ }).click();
  await playFight(page, /Raid fight over|KILL SHOT/);
  await page.getByRole("button", { name: /Back to the raid/ }).click();
  await expect(bar).toBeVisible();
  expect(Number(await bar.getAttribute("aria-valuenow"))).toBeLessThan(before);
  await expect(page.getByRole("button", { name: /Fight \(2\/3\)/ })).toBeVisible();
});

test("arena: hero battle and trivia duel between two players update ratings and head-to-head", async ({ browser }) => {
  const stamp = Date.now().toString().slice(-6);
  const a = await newHero(browser, /Rogue/, `DuelA${stamp}`);
  const b = await newHero(browser, /Wizard/, `DuelB${stamp}`);

  // Hero Battle: A challenges B (Fair Fight) and fights B's ghost
  await a.goto("/arena");
  await a.locator("li", { hasText: `DuelB${stamp}` }).getByRole("button", { name: "Challenge" }).click();
  await a.getByLabel(/Fair Fight/).check();
  await a.getByRole("button", { name: "Send challenge" }).click();
  await expect(a).toHaveURL(/\/arena\/duel\//);
  await a.getByRole("button", { name: "Fight!" }).click();
  await playFight(a, /VICTORY!|DEFEAT/);
  await a.getByRole("button", { name: "Continue" }).click();

  // B sees the badge, accepts, fights back
  await b.goto("/arena");
  await expect(b.getByLabel(/duels waiting for you/)).toBeVisible();
  await b.getByRole("button", { name: "Accept" }).first().click();
  await expect(b).toHaveURL(/\/arena\/duel\//);
  await b.getByRole("button", { name: "Fight!" }).click();
  await playFight(b, /VICTORY!|DEFEAT/);
  await b.getByRole("button", { name: "Continue" }).click();
  await expect(b.getByText(/YOU WIN!|DEFEAT|DRAW/)).toBeVisible();
  await expect(b.getByRole("button", { name: "Watch" })).toBeVisible();

  // Trivia Duel: B challenges A
  await b.goto("/arena");
  await b.locator("li", { hasText: `DuelA${stamp}` }).getByRole("button", { name: "Challenge" }).click();
  await b.getByRole("button", { name: /Trivia Duel/ }).last().click();
  await b.getByRole("button", { name: "Send challenge" }).click();
  await expect(b).toHaveURL(/\/arena\/duel\//);
  const duelUrl = b.url();
  for (const [p, accept] of [[b, false], [a, true]] as const) {
    if (accept) {
      await p.goto(duelUrl);
      await p.getByRole("button", { name: "Accept" }).click();
    }
    await p.getByRole("button", { name: /^(Start|Continue)$/ }).click();
    for (let i = 0; i < 5; i++) {
      await p.getByLabel("Your answer").fill("zzzz");
      await p.getByRole("button", { name: "Skip" }).click();
      await p.getByRole("button", { name: /Next question|Finish/ }).click();
    }
  }
  await a.goto(duelUrl);
  await expect(a.getByText(/YOU WIN!|DEFEAT|DRAW/)).toBeVisible();

  // head-to-head shows on the profile
  await a.goto(`/u/DuelA${stamp}`);
  await expect(a.getByText(new RegExp(`DuelA${stamp} \\d – \\d DuelB${stamp}`))).toBeVisible();
});

test("live trivia duel: invite pop-up, same question on both screens, rounds resolve together", async ({ browser }) => {
  test.setTimeout(300_000);
  const stamp = Date.now().toString().slice(-6);
  const a = await newHero(browser, /Hunter/, `LiveA${stamp}`);
  const b = await newHero(browser, /Shaman/, `LiveB${stamp}`);
  await b.goto("/arena"); // B is online (heartbeat)
  await a.goto("/arena");
  await a.locator("li", { hasText: `LiveB${stamp}` }).getByRole("button", { name: /Live duel/ }).click();
  await expect(a).toHaveURL(/\/arena\/live\//);
  await expect(b.getByRole("alertdialog", { name: /Live duel invite/ })).toBeVisible({ timeout: 20_000 });
  await b.getByRole("link", { name: "Join" }).click();
  await b.getByRole("button", { name: "Join" }).click();
  await expect(a.getByLabel("Your answer")).toBeVisible({ timeout: 15_000 });
  await expect(b.getByLabel("Your answer")).toBeVisible({ timeout: 15_000 });
  const pa = await a.locator("p.font-pixel.text-\\[19px\\]").first().textContent();
  const pb = await b.locator("p.font-pixel.text-\\[19px\\]").first().textContent();
  expect(pa).toBe(pb);
  // nobody answers: every round times out and both screens reach the same result
  await expect(a.getByText(/YOU WIN!|DEFEAT|DRAW/)).toBeVisible({ timeout: 200_000 });
  await expect(b.getByText(/YOU WIN!|DEFEAT|DRAW/)).toBeVisible({ timeout: 20_000 });
});
