import { expect, type Page, type APIRequestContext } from "@playwright/test";

export function uniqueEmail(prefix = "hero") {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@e2e.test`;
}

export function uniqueName(prefix = "Hero") {
  return `${prefix.slice(0, 6)}${Date.now() % 1e7}${Math.floor(Math.random() * 1e3)}`;
}

/** New account via the name-only login; the login name is also the hero name. */
export async function signUp(page: Page, name = uniqueName()) {
  await page.goto("/login");
  // a cold dev server can still be hydrating: wait until the page is idle so the form is wired up
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Your name").fill(name);
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(page).toHaveURL(/\/create/, { timeout: 15_000 });
  return name;
}

export async function latestMailLink(request: APIRequestContext, to: string, pattern: RegExp): Promise<string> {
  for (let i = 0; i < 20; i++) {
    const res = await request.get(`/api/dev/outbox?to=${encodeURIComponent(to)}`);
    const { mails } = (await res.json()) as { mails: { text: string; subject: string }[] };
    for (const m of [...mails].reverse()) {
      const match = m.text.match(/https?:\/\/\S+/);
      if (match && pattern.test(m.subject)) return match[0];
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`No mail for ${to} matching ${pattern}`);
}
