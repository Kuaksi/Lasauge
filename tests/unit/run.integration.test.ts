/**
 * Integration tests for the server-authoritative daily run (needs Postgres; uses TEST_DATABASE_URL).
 * Times are injected, so we can fake the clock across midnight ET and DST changes.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgresql://lasauge:lasauge@localhost:5432/lasauge_test";

const { db } = await import("@/lib/server/db");
const { startRun, submitAnswer, getQuestState, serveNext, runResults } = await import("@/lib/server/run");
const { ensureDailySet } = await import("@/lib/server/daily");
const { bonusState, startBonus, answerBonus } = await import("@/lib/server/bonus");
const { dayKeyFor } = await import("@/lib/time/day");
type AnswerResult = import("@/lib/server/run").AnswerResult;

const tag = `it${Date.now()}`;
const CATS = ["c1", "c2", "c3", "c4", "c5", "c6", "c7", "c8"];

async function makeCharacter(n: number) {
  const user = await db.user.create({ data: { id: `${tag}-u${n}`, name: "t", email: `${tag}-${n}@x.test`, emailVerified: true } });
  return db.character.create({ data: { userId: user.id, name: `${tag}${n}`, nameKey: `${tag}${n}`.toLowerCase(), class: "WIZARD", appearance: {} } });
}

beforeAll(async () => {
  // A private pool for this test run: wipe sets so selection only sees our questions.
  await db.dailySet.deleteMany({ where: { dayKey: { in: ["2026-03-08", "2026-03-09", "2026-11-01"] } } });
  await db.question.updateMany({ data: { active: false } });
  for (let i = 0; i < 16; i++) {
    await db.question.create({
      data: {
        id: `${tag}-q${i}`,
        category: CATS[i % CATS.length],
        difficulty: "easy",
        prompt: `Test prompt ${i}`,
        shuffleKey: `${tag}-${String(i).padStart(2, "0")}`,
        answers: { create: [{ canonical: "Ifrit", aliases: [], seedPopularity: 0.6 }, { canonical: "Knights of the Round", aliases: ["KotR"], seedPopularity: 0.4 }] },
      },
    });
  }
});

afterAll(async () => {
  await db.question.deleteMany({ where: { id: { startsWith: tag } } });
  await db.question.updateMany({ data: { active: true } });
  await db.user.deleteMany({ where: { id: { startsWith: tag } } });
  await db.$disconnect();
});

describe("daily run", () => {
  it("assigns the same set to everyone and switches day at 00:00 ET across DST", async () => {
    // 2026-03-08 is spring-forward day. 03:59 UTC Mar 9 is still Mar 8 in New York (EDT).
    const before = new Date("2026-03-09T03:59:00Z");
    const after = new Date("2026-03-09T04:00:30Z");
    expect(dayKeyFor(before)).toBe("2026-03-08");
    expect(dayKeyFor(after)).toBe("2026-03-09");
    const a = await ensureDailySet("2026-03-08");
    const b = await ensureDailySet("2026-03-08");
    expect(a).toEqual(b);
    const c = await ensureDailySet("2026-03-09");
    expect(c.questionIds.some((id) => a.questionIds.includes(id))).toBe(false);
    expect(new Set(a.questionIds.map((id) => CATS[Number(id.split("-q")[1]) % CATS.length])).size).toBe(7);
  });

  it("lets players retry wrong guesses, rejects answers after 30s + 1.5s grace, and serves one question at a time", async () => {
    const ch = await makeCharacter(1);
    const day = "2026-11-01"; // fall-back DST day
    const t0 = new Date("2026-11-01T16:00:00Z");
    const s = await startRun(ch, day, t0);
    expect(s.current?.index).toBe(0);
    // asking for the next question while one is open returns the same one
    const again = await serveNext(ch, day, new Date(t0.getTime() + 5000));
    expect(again.current?.index).toBe(0);

    const wrong = await submitAnswer(ch, day, 0, "bahamut", new Date(t0.getTime() + 10_000));
    expect(wrong).toMatchObject({ retry: true });
    const ok = (await submitAnswer(ch, day, 0, "kotr", new Date(t0.getTime() + 31_000))) as AnswerResult;
    expect(ok.correct).toBe(true);
    expect(ok.matched).toBe("Knights of the Round");
    expect(ok.item).not.toBeNull();
    // any unlocked gear type can drop (level 1: weapon, helmet, chest, pants, amulet)
    expect(["weapon", "helmet", "chest", "pants", "amulet"]).toContain(ok.item!.slot);
    expect(ok.slot).toBe(ok.item!.slot);
    await expect(submitAnswer(ch, day, 0, "ifrit", new Date(t0.getTime() + 22_000))).rejects.toThrow(/already answered/);

    const t1 = new Date(t0.getTime() + 60_000);
    await serveNext(ch, day, t1);
    const late = (await submitAnswer(ch, day, 1, "Ifrit", new Date(t1.getTime() + 31_600))) as AnswerResult;
    expect(late.correct).toBe(false);
    expect(late.timedOut).toBe(true);
    expect(late.essenceGained).toBe(5);
  });

  it("expires an unanswered question when the next one is requested, and finishes after 7", async () => {
    const ch = await makeCharacter(2);
    const day = "2026-11-01";
    let t = new Date("2026-11-01T18:00:00Z");
    await startRun(ch, day, t);
    for (let i = 0; i < 7; i++) {
      t = new Date(t.getTime() + 40_000); // let every question time out
      const st = await serveNext(ch, day, t);
      if (i < 6) expect(st.current?.index).toBe(i + 1);
    }
    const final = await getQuestState(ch, day, new Date(t.getTime() + 40_000));
    expect(final.status).toBe("finished");
    expect(final.totalScore).toBe(0);
    const fresh = await db.character.findUniqueOrThrow({ where: { id: ch.id } });
    expect(fresh.essence).toBe(35);
    expect(fresh.streak).toBe(1);
  });

  it("counts answers atomically under concurrency", async () => {
    const chars = await Promise.all([3, 4, 5, 6, 7, 8].map(makeCharacter));
    const day = "2026-03-08";
    const t = new Date("2026-03-08T15:00:00Z");
    await Promise.all(chars.map((c) => startRun(c, day, t)));
    await Promise.all(chars.map((c) => submitAnswer(c, day, 0, "Ifrit", new Date(t.getTime() + 3000))));
    const set = await ensureDailySet(day);
    const counts = await db.answerDailyCount.findMany({ where: { dayKey: day, questionId: set.questionIds[0] } });
    expect(counts.reduce((a, c) => a + c.count, 0)).toBe(6);
  });

  it("shows other players' answers once you've finished", async () => {
    const [a, b] = await Promise.all([9, 10].map(makeCharacter));
    const day = "2026-11-01";
    let t = new Date("2026-11-01T20:00:00Z");
    for (const c of [a, b]) await startRun(c, day, t);
    await submitAnswer(a, day, 0, "Ifrit", new Date(t.getTime() + 2000));
    await submitAnswer(b, day, 0, "kotr", new Date(t.getTime() + 2000));
    expect(await runResults(a, day, { emailVerified: true, appUrl: "x" })).toBeNull(); // not finished yet
    for (let i = 1; i < 7; i++) {
      t = new Date(t.getTime() + 40_000);
      await serveNext(a, day, t);
    }
    t = new Date(t.getTime() + 40_000);
    await getQuestState(a, day, t);
    const res = await runResults(a, day, { emailVerified: true, appUrl: "x" });
    expect(res).not.toBeNull();
    expect(res!.answers[0].others).toContainEqual(expect.objectContaining({ name: b.name, answer: "Knights of the Round" }));
  });

  it("sells bonus questions for Essence after the daily quest (no leaderboard points)", async () => {
    const c = await makeCharacter(11);
    const day = "2026-11-01";
    let t = new Date("2026-11-01T21:00:00Z");
    await startRun(c, day, t);
    await expect(startBonus(c, day, t)).rejects.toThrow(/daily quest first/);
    for (let i = 1; i < 7; i++) {
      t = new Date(t.getTime() + 40_000);
      await serveNext(c, day, t);
    }
    t = new Date(t.getTime() + 40_000);
    await getQuestState(c, day, t);
    await db.character.update({ where: { id: c.id }, data: { essence: 100 } });
    const s0 = await bonusState(c, day, t);
    expect(s0.unlocked).toBe(true);
    expect(s0.cost).toBe(30);
    const s1 = await startBonus(c, day, t);
    expect(s1.current).not.toBeNull();
    expect(s1.essence).toBe(70);
    expect((await answerBonus(c, day, 0, "definitely not an answer", new Date(t.getTime() + 2000))) as { retry?: boolean }).toMatchObject({ retry: true });
    const res = (await answerBonus(c, day, 0, "Ifrit", new Date(t.getTime() + 3000))) as AnswerResult;
    expect(res.correct).toBe(true);
    const run = await db.run.findUniqueOrThrow({ where: { characterId_dayKey: { characterId: c.id, dayKey: day } } });
    expect(run.totalScore).toBe(0); // bonus points never reach the leaderboard
    expect((await bonusState(c, day, t)).cost).toBe(45);
  });
});
