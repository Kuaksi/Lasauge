/**
 * 1v1 arena: trivia duels only — Elo, rivalries, expiry; hero duels and wagers are gone (needs Postgres).
 */
import { afterAll, describe, expect, it } from "vitest";

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgresql://lasauge:lasauge@localhost:5432/lasauge_test";

const { db } = await import("@/lib/server/db");
const arena = await import("@/lib/server/arena");

const tag = `ar${Date.now()}`;
let n = 0;
async function makeCharacter(cls: "WIZARD" | "WARRIOR" | "ROGUE" = "WIZARD", essence = 500) {
  n++;
  const user = await db.user.create({ data: { id: `${tag}-u${n}`, name: "t", email: `${tag}-${n}@x.test`, emailVerified: true } });
  return db.character.create({ data: { userId: user.id, name: `${tag}${n}`, nameKey: `${tag}${n}`.toLowerCase(), class: cls, appearance: {}, essence } });
}
async function qs(count: number) {
  for (let i = 0; i < count; i++)
    await db.question.create({
      data: {
        id: `${tag}-q${i}`,
        category: "c1",
        difficulty: "easy",
        prompt: `Arena prompt ${i}`,
        shuffleKey: `${tag}-${i}`,
        answers: { create: [{ canonical: "Apple", aliases: [], seedPopularity: 0.6, tier: "common" }, { canonical: "Durian", aliases: [], seedPopularity: 0.01, tier: "epic" }] },
      },
    });
}

afterAll(async () => {
  const ids = (await db.character.findMany({ where: { name: { startsWith: tag } }, select: { id: true } })).map((c) => c.id);
  await db.duel.deleteMany({ where: { OR: [{ challengerId: { in: ids } }, { opponentId: { in: ids } }] } });
  await db.arenaRating.deleteMany({ where: { characterId: { in: ids } } });
  await db.question.deleteMany({ where: { id: { startsWith: tag } } });
  await db.user.deleteMany({ where: { id: { startsWith: tag } } });
  await db.$disconnect();
});

describe("hero duels and wagers are gone", () => {
  it("rejects hero-mode challenges and charges no Essence", async () => {
    const a = await makeCharacter("WARRIOR"), b = await makeCharacter("ROGUE");
    await expect(arena.challenge(a, { opponentId: b.id, mode: "hero" })).rejects.toThrow(/trivia duel/);
    expect(await db.duel.count({ where: { challengerId: a.id } })).toBe(0);
    expect((await db.character.findUniqueOrThrow({ where: { id: a.id } })).essence).toBe(500);
  });

  it("closes leftover open hero duels as expired and refunds their old wagers", async () => {
    const a = await makeCharacter(), b = await makeCharacter();
    const d = await db.duel.create({ data: { mode: "hero", challengerId: a.id, opponentId: b.id, wager: 50, accepted: true, data: { fights: {} }, expiresAt: new Date(Date.now() + 86_400_000) } });
    const lobby = await arena.arenaLobby(a);
    expect(lobby.duels.find((x) => x.id === d.id)).toBeUndefined();
    expect((await db.duel.findUniqueOrThrow({ where: { id: d.id } })).status).toBe("expired");
    expect((await db.character.findUniqueOrThrow({ where: { id: a.id } })).essence).toBe(550);
    expect((await db.character.findUniqueOrThrow({ where: { id: b.id } })).essence).toBe(550);
  });
});

describe("trivia duel", () => {
  it("declining a challenge closes it", async () => {
    const a = await makeCharacter(), b = await makeCharacter();
    const { id } = await arena.challenge(a, { opponentId: b.id });
    await arena.respond(b, id, false);
    expect((await db.duel.findUniqueOrThrow({ where: { id } })).status).toBe("declined");
    const c2 = await arena.challenge(a, { opponentId: b.id });
    await db.duel.update({ where: { id: c2.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await arena.arenaLobby(a);
    expect((await db.duel.findUniqueOrThrow({ where: { id: c2.id } })).status).toBe("expired");
  });

  it("both get the same 5 questions; the rarer correct answer wins each round", async () => {
    await db.question.updateMany({ where: { NOT: { id: { startsWith: tag } } }, data: { active: false } });
    try {
      await qs(6);
      const a = await makeCharacter(), b = await makeCharacter();
      const { id } = await arena.challenge(a, { opponentId: b.id, mode: "trivia" });
      await expect(arena.challenge(b, { opponentId: a.id })).rejects.toThrow(/already/);
      await arena.respond(b, id, true);
      for (const [c, word] of [[a, "durian"], [b, "apple"]] as const) {
        for (let i = 0; i < 5; i++) {
          const q = await arena.nextDuelQuestion(c, id);
          expect(q.done).toBe(false);
          const wrong = await arena.answerDuelQuestion(c, id, i, "banana");
          expect(wrong.retry).toBe(true);
          await arena.answerDuelQuestion(c, id, i, word);
        }
      }
      const d = await db.duel.findUniqueOrThrow({ where: { id } });
      expect(d.status).toBe("done");
      expect(d.winnerId).toBe(a.id);
      const st = (await arena.duelState(a, id)) as { myAnswers?: unknown[]; theirAnswers?: unknown[] };
      expect(st.myAnswers).toHaveLength(5);
      expect(st.theirAnswers?.[0]).toMatchObject({ answer: "Apple", tier: "common" });
      // Elo moves, nobody earns Essence or loot
      const [rw, rl] = await Promise.all([
        db.arenaRating.findUniqueOrThrow({ where: { characterId_mode: { characterId: a.id, mode: "trivia" } } }),
        db.arenaRating.findUniqueOrThrow({ where: { characterId_mode: { characterId: b.id, mode: "trivia" } } }),
      ]);
      expect(rw.rating).toBe(1016);
      expect(rl.rating).toBe(984);
      expect((await db.character.findUniqueOrThrow({ where: { id: a.id } })).essence).toBe(500);
      expect(await db.item.count({ where: { characterId: a.id } })).toBe(0);
      const rec = await arena.rivalries(a.id);
      expect(rec[0]).toMatchObject({ id: b.id, w: 1, l: 0, rival: true });
      const lobby = await arena.arenaLobby(a);
      expect(lobby.me.trivia.wins).toBe(1);
      expect(lobby.players.find((p) => p.id === b.id)).toMatchObject({ h2h: { w: 1, l: 0 }, rival: true });
    } finally {
      await db.question.updateMany({ data: { active: true } });
    }
  });
});
