import { expect, type Page, type APIRequestContext } from "@playwright/test";

export function uniqueEmail(prefix = "hero") {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@e2e.test`;
}

export async function signUp(page: Page, email: string, password = "Sw0rdfish-Raid!") {
  await page.goto("/signup");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password").fill(password);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create Account" }).click();
  await expect(page).toHaveURL(/\/create/);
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
