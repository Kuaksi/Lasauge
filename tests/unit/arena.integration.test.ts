/**
 * 1v1 arena: hero battles vs ghosts, trivia duels, Elo, wagers, rivalries, expiry (needs Postgres).
 */
import { afterAll, describe, expect, it } from "vitest";

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgresql://lasauge:lasauge@localhost:5432/lasauge_test";

const { db } = await import("@/lib/server/db");
const arena = await import("@/lib/server/arena");
const { autoDuel } = await import("@/lib/combat/pvp");

const tag = `ar${Date.now()}`;
let n = 0;
async function makeCharacter(cls: "WIZARD" | "WARRIOR" | "ROGUE" = "WIZARD", essence = 500) {
  n++;
  const user = await db.user.create({ data: { id: `${tag}-u${n}`, name: "t", email: `${tag}-${n}@x.test`, emailVerified: true } });
  return db.character.create({ data: { userId: user.id, name: `${tag}${n}`, nameKey: `${tag}${n}`.toLowerCase(), class: cls, appearance: {}, level: 12, essence } });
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

describe("hero battle", () => {
  it("both sides fight the other's ghost; the server replays; Elo, wager and head-to-head update", async () => {
    const a = await makeCharacter("WARRIOR"), b = await makeCharacter("ROGUE");
    const { id } = await arena.challenge(a, { opponentId: b.id, mode: "hero", fair: true, wager: 100 });
    expect((await db.character.findUniqueOrThrow({ where: { id: a.id } })).essence).toBe(400);
    await expect(arena.startDuelFight(b, id)).rejects.toThrow(/Accept/);
    // the challenger attacks first
    const fa = await arena.startDuelFight(a, id);
    expect(fa.attacker.level).toBe(fa.ghost.level); // Fair Fight
    const ra = await arena.finishDuelFight(a, id, autoDuel(fa.seed, fa.attacker, fa.ghost).inputs);
    expect(ra.resolved).toBeNull();
    await expect(arena.finishDuelFight(a, id, [])).rejects.toThrow(/already/);
    await arena.respond(b, id, true);
    const st = (await arena.duelState(b, id)) as { theirFight?: { inputs?: unknown } | null };
    expect(st.theirFight?.inputs ?? null).toBeNull(); // no peeking before fighting
    const fb = await arena.startDuelFight(b, id);
    const rb = await arena.finishDuelFight(b, id, autoDuel(fb.seed, fb.attacker, fb.ghost).inputs);
    expect(rb.resolved).not.toBeNull();
    const d = await db.duel.findUniqueOrThrow({ where: { id } });
    expect(d.status).toBe("done");
    const winner = d.winnerId!, loser = winner === a.id ? b.id : a.id;
    const [rw, rl] = await Promise.all([
      db.arenaRating.findUniqueOrThrow({ where: { characterId_mode: { characterId: winner, mode: "hero" } } }),
      db.arenaRating.findUniqueOrThrow({ where: { characterId_mode: { characterId: loser, mode: "hero" } } }),
    ]);
    expect(rw.rating).toBe(1016);
    expect(rl.rating).toBe(984);
    const w = await db.character.findUniqueOrThrow({ where: { id: winner } });
    expect(w.essence).toBe(400 + 200 + 20); // the pot + win Essence
    const rec = await arena.rivalries(winner);
    expect(rec[0]).toMatchObject({ id: loser, w: 1, l: 0, rival: true });
  });

  it("declining or letting a challenge expire refunds wagers", async () => {
    const a = await makeCharacter(), b = await makeCharacter();
    const { id } = await arena.challenge(a, { opponentId: b.id, mode: "hero", fair: false, wager: 50 });
    await arena.respond(b, id, false);
    expect((await db.character.findUniqueOrThrow({ where: { id: a.id } })).essence).toBe(500);
    const c2 = await arena.challenge(a, { opponentId: b.id, mode: "hero", fair: false, wager: 50 });
    await arena.respond(b, c2.id, true);
    await db.duel.update({ where: { id: c2.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await arena.arenaLobby(a);
    expect((await db.duel.findUniqueOrThrow({ where: { id: c2.id } })).status).toBe("expired");
    expect((await db.character.findUniqueOrThrow({ where: { id: a.id } })).essence).toBe(500);
    expect((await db.character.findUniqueOrThrow({ where: { id: b.id } })).essence).toBe(500);
  });
});

describe("trivia duel", () => {
  it("both get the same 5 questions; the rarer correct answer wins each round", async () => {
    await db.question.updateMany({ where: { NOT: { id: { startsWith: tag } } }, data: { active: false } });
    try {
      await qs(6);
      const a = await makeCharacter(), b = await makeCharacter();
      const { id } = await arena.challenge(a, { opponentId: b.id, mode: "trivia", fair: false, wager: 0 });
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
    } finally {
      await db.question.updateMany({ data: { active: true } });
    }
  });
});
