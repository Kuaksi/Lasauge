import { expect, test } from "@playwright/test";
import pg from "pg";
import { signUp } from "./helpers";

const testDb = process.env.TEST_DATABASE_URL ?? "postgresql://lasauge:lasauge@localhost:5432/lasauge_test";

test("shop: try on the Final Fantasy set, buy a piece with gold and one with Essence, wear it", async ({ page }) => {
  const name = await signUp(page);
  await page.getByRole("button", { name: /Next: Look/ }).click();
  await page.getByRole("button", { name: /Next: Begin/ }).click();
  await page.getByRole("button", { name: "Begin Your Legend" }).click();
  await expect(page).toHaveURL(/\/hub/);

  // a fresh hero is broke: give them a purse
  const db = new pg.Client({ connectionString: testDb });
  await db.connect();
  await db.query(`update "Character" set gold = 400, essence = 1500, class = 'WARRIOR' where name = $1`, [name]);
  await db.end();

  await page.goto("/shop");
  await expect(page.getByRole("heading", { name: "Final Fantasy Collection" })).toBeVisible();
  await expect(page.getByTitle("Your gold")).toHaveText("🪙 400");
  // a Warrior is offered the Buster Blade; other classes' weapons are locked
  await expect(page.getByRole("button", { name: "Try on Buster Blade" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Try on Artemis Bow" })).toHaveCount(0);
  // the big preview: the full set on your own hero, from every angle and in battle poses, with a before/after compare
  await page.getByRole("button", { name: "👁 Preview the full set on me" }).click();
  const pv = page.getByRole("dialog", { name: "👁 Final Fantasy Set" });
  await expect(pv.getByRole("img", { name: "You wearing Final Fantasy Set" })).toBeVisible();
  for (const tab of ["Side", "Back", "⚔ Attack", "✨ Cast", "Front"]) {
    await pv.getByRole("tab", { name: tab }).click();
    await expect(pv.getByRole("tab", { name: tab })).toHaveAttribute("aria-selected", "true");
  }
  await pv.getByRole("button", { name: /Compare/ }).click();
  await expect(pv.getByRole("img", { name: "You as you are now" })).toBeVisible();
  await pv.getByRole("button", { name: "Done" }).click();
  await expect(pv).toBeHidden();
  await page.getByRole("button", { name: "Take all off" }).click();
  await expect(page.getByRole("button", { name: "Try on Buster Blade" })).toHaveAttribute("aria-pressed", "false");

  // too expensive: the gold button says how much is missing
  await page.getByRole("button", { name: /^SOLDIER 1st Class Uniform,/ }).click();
  await expect(page.getByRole("button", { name: /need 100 more/ })).toBeDisabled();
  await page.keyboard.press("Escape");

  // buy the Chocobo Boots with gold
  await page.getByRole("button", { name: /^Chocobo Boots,/ }).click();
  await page.getByRole("button", { name: "👁 Preview on me" }).click();
  await expect(page.getByRole("img", { name: "You wearing Chocobo Boots" })).toBeVisible();
  await page.getByRole("dialog", { name: "👁 Chocobo Boots" }).getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: /🪙 150/ }).click();
  await page.getByRole("button", { name: "Buy it!" }).click();
  await expect(page.getByRole("dialog", { name: "It's yours!" })).toBeVisible();
  await page.getByRole("button", { name: "Keep shopping" }).click();
  await expect(page.getByTitle("Your gold")).toHaveText("🪙 250");

  // buy the Materia Belt with Essence, and wear it right away
  await page.getByRole("button", { name: /^Materia Belt,/ }).click();
  await page.getByRole("button", { name: /💠 1,000/ }).click();
  await page.getByRole("button", { name: "Buy it!" }).click();
  await page.getByRole("button", { name: "Wear it now" }).click();
  await expect(page.getByText("Looking sharp!")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Materia Belt,.*owned/ })).toBeVisible();

  // the next collections are teasers until their drop day: a mystery silhouette and a countdown, nothing to buy
  // (only the ones still locked today, so this keeps passing after the drops)
  const { collections } = (await (await page.request.get("/api/shop")).json()) as { collections: { set: string; live: boolean; dropsAt: string }[] };
  const upcoming = collections.filter((c) => !c.live).map((c) => [c.set, new Date(c.dropsAt).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" })]);
  for (const [tab, day] of upcoming) {
    await page.getByRole("tab", { name: new RegExp(tab) }).click();
    await expect(page.getByRole("tab", { name: new RegExp(tab) })).toContainText(`🔒 ${day}`);
    await expect(page.getByRole("heading", { name: `${tab} Collection` })).toBeVisible();
    await expect(page.getByRole("timer", { name: `${tab} drops in` })).toHaveText(/\d+d \d\dh \d\dm \d\ds/);
    await expect(page.getByRole("img", { name: `A mystery silhouette of the ${tab} set` })).toBeVisible();
    await expect(page.getByRole("button", { name: /Preview the full set/ })).toHaveCount(0);
  }
  if (upcoming.some(([set]) => set === "Transformers")) {
    const locked = await page.request.post("/api/shop/buy", { data: { id: "tf-matrix-belt", currency: "gold" } });
    expect(locked.status()).toBe(403);
  }
  await page.getByRole("tab", { name: /Final Fantasy/ }).click();

  const inv = (await (await page.request.get("/api/items")).json()) as { gold: number; essence: number; items: { cosmeticId?: string; equipped: boolean }[] };
  expect([inv.gold, inv.essence]).toEqual([250, 500]);
  expect(inv.items.find((i) => i.cosmeticId === "ff-materia-belt")?.equipped).toBe(true);
  expect(inv.items.find((i) => i.cosmeticId === "ff-chocobo-boots")?.equipped).toBe(false);
});
