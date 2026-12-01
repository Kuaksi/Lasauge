import { expect, test } from "@playwright/test";
import { signUp } from "./helpers";

test("a boss fight that used a Trivia Strike is accepted when it ends", async ({ page }) => {
  await signUp(page);
  await page.getByRole("button", { name: /Next: Look/ }).click();
  await page.getByRole("button", { name: /Next: Begin/ }).click();
  await page.getByRole("button", { name: "Begin Your Legend" }).click();
  await expect(page).toHaveURL(/\/hub/);
  const api = page.request;
  const start = await (await api.post("/api/battle/start", { data: { stageId: 1 } })).json();
  expect(start.profile.triviaStrike).toBe(true);
  expect((await api.post("/api/battle/trivia", { data: { attemptId: start.attemptId } })).ok()).toBe(true);
  expect((await api.post("/api/battle/trivia", { data: { attemptId: start.attemptId, answer: "zzz" } })).ok()).toBe(true);
  const inputs = ["trivia", ...Array(40).fill("attack")];
  const fin = await api.post("/api/battle/finish", { data: { attemptId: start.attemptId, inputs } });
  expect(fin.status(), await fin.text()).toBe(200);
});
