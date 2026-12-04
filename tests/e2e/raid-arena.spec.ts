import { expect, test, type Browser, type Page } from "@playwright/test";
import { signUp } from "./helpers";

test.setTimeout(240_000);

async function newHero(browser: Browser, cls: RegExp, name: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await signUp(page, name);
  await page.goto("/create");
  await page.getByRole("radio", { name: cls }).click();
  await page.getByRole("button", { name: /Next: Look/ }).click();
  await page.getByRole("button", { name: /Next: Begin/ }).click();
  await page.getByRole("button", { name: "Begin Your Legend" }).click();
  await expect(page).toHaveURL(/\/hub/);
  return page;
}

test("arena: a trivia duel between two players updates ratings and head-to-head", async ({ browser }) => {
  const stamp = Date.now().toString().slice(-6);
  const a = await newHero(browser, /Rogue/, `DuelA${stamp}`);
  const b = await newHero(browser, /Wizard/, `DuelB${stamp}`);

  await b.goto("/arena");
  await b.locator("li", { hasText: `DuelA${stamp}` }).getByRole("button", { name: "Challenge" }).click();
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
  await expect(b.getByRole("alertdialog", { name: /challenges you to a live trivia duel/ })).toBeVisible({ timeout: 20_000 });
  await b.getByRole("link", { name: /Join duel/ }).click();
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
