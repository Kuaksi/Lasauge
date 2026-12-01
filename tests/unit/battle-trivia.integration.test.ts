/** Trivia Strike end to end: question → graded multiplier → the server's replay uses it (needs Postgres). */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgresql://lasauge:lasauge@localhost:5432/lasauge_test";

const { db } = await import("@/lib/server/db");
const { startBattle, triviaQuestion, triviaAnswer, finishBattle } = await import("@/lib/server/battle");
const { Battle, TRIVIA_STRIKE } = await import("@/lib/combat/engine");
const { stageSpec } = await import("@/lib/combat/stages");

const tag = `ts${Date.now()}`;
let questionIds: string[] = [];

beforeAll(async () => {
  // only our questions are active while this file runs
  questionIds = (await db.question.findMany({ where: { active: true }, select: { id: true } })).map((q) => q.id);
  await db.question.updateMany({ data: { active: false } });
  await db.question.create({
    data: {
      id: `${tag}-q`, category: "c1", difficulty: "easy", prompt: "Name a planet", shuffleKey: tag,
      answers: { create: [{ canonical: "Mars", aliases: [], seedPopularity: 0.6, tier: "common" }, { canonical: "Neptune", aliases: [], seedPopularity: 0.1, tier: "mythic" }] },
    },
  });
});

afterAll(async () => {
  await db.question.deleteMany({ where: { id: { startsWith: tag } } });
  if (questionIds.length) await db.question.updateMany({ where: { id: { in: questionIds } }, data: { active: true } });
  await db.user.deleteMany({ where: { id: { startsWith: tag } } });
  await db.$disconnect();
});

describe("Trivia Strike", () => {
  it("a Mythic answer becomes a ×6 strike that the server verifies on replay", async () => {
    const user = await db.user.create({ data: { id: `${tag}-u`, name: "t", email: `${tag}@x.test`, emailVerified: true } });
    const c = await db.character.create({ data: { userId: user.id, name: tag, nameKey: tag, class: "WARRIOR", appearance: {}, level: 10 } });
    const start = await startBattle(c, 1);
    expect(start.profile.triviaStrike).toBe(true);
    expect(start.profile.triviaMults).toEqual([]);

    const q = await triviaQuestion(c, start.attemptId);
    expect(q.prompt).toBe("Name a planet");
    // asking again while it's open returns the same question
    expect((await triviaQuestion(c, start.attemptId)).prompt).toBe("Name a planet");
    const a = await triviaAnswer(c, start.attemptId, "neptune");
    expect(a).toMatchObject({ correct: true, tier: "mythic", mult: TRIVIA_STRIKE.mult.mythic, mults: [TRIVIA_STRIKE.mult.mythic] });
    await expect(triviaAnswer(c, start.attemptId, "mars")).rejects.toThrow(/No question/);

    // play the fight on the "client" with the granted multiplier, then let the server replay it
    const b = new Battle(start.seed, stageSpec(1), { ...start.profile, triviaMults: a.mults });
    const inputs: ("trivia" | "attack")[] = [];
    inputs.push("trivia");
    b.act("trivia");
    while (!b.over && inputs.length < 60) {
      inputs.push("attack");
      b.act("attack");
    }
    const done = await finishBattle(c, start.attemptId, inputs);
    expect(done.result).toBe(b.result);
    expect(done.turns).toBe(b.turn);
  });

  it("a wrong answer is a weak swing", async () => {
    const c = await db.character.findUniqueOrThrow({ where: { nameKey: tag } });
    const start = await startBattle(c, 1);
    await triviaQuestion(c, start.attemptId);
    const a = await triviaAnswer(c, start.attemptId, "Pluto");
    expect(a).toMatchObject({ correct: false, mult: TRIVIA_STRIKE.miss });
    expect(a.examples).toContain("Mars");
  });
});
