/**
 * Live play over polling: presence and a synchronized live trivia duel (needs Postgres).
 * The clock is injected so rounds and timeouts can be tested without waiting.
 */
import { afterAll, describe, expect, it } from "vitest";

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgresql://lasauge:lasauge@localhost:5432/lasauge_test";

const { db } = await import("@/lib/server/db");
const live = await import("@/lib/server/live");
const arena = await import("@/lib/server/arena");
const { dayKeyFor } = await import("@/lib/time/day");
const { LIVE } = await import("@/lib/live/config");

const tag = `lv${Date.now()}`;
let n = 0;
async function makeCharacter(cls: "WIZARD" | "WARRIOR" = "WIZARD", essence = 0) {
  n++;
  const user = await db.user.create({ data: { id: `${tag}-u${n}`, name: "t", email: `${tag}-${n}@x.test`, emailVerified: true } });
  return db.character.create({ data: { userId: user.id, name: `${tag}${n}`, nameKey: `${tag}${n}`.toLowerCase(), class: cls, appearance: {}, essence, lastSeenAt: new Date(), lastRunDay: dayKeyFor() } });
}

afterAll(async () => {
  const ids = (await db.character.findMany({ where: { name: { startsWith: tag } }, select: { id: true } })).map((c) => c.id);
  await db.duel.deleteMany({ where: { OR: [{ challengerId: { in: ids } }, { opponentId: { in: ids } }] } });
  await db.arenaRating.deleteMany({ where: { characterId: { in: ids } } });
  await db.question.deleteMany({ where: { id: { startsWith: tag } } });
  await db.user.deleteMany({ where: { id: { startsWith: tag } } });
  await db.$disconnect();
});

describe("presence", () => {
  it("heartbeat marks online and shows live invites", async () => {
    const a = await makeCharacter(), b = await makeCharacter();
    expect(live.isOnline(new Date())).toBe(true);
    expect(live.isOnline(new Date(Date.now() - LIVE.onlineMs - 1000))).toBe(false);
    await db.character.update({ where: { id: b.id }, data: { lastSeenAt: new Date(Date.now() - 10 * 60_000) } });
    await expect(live.inviteLive(a, b.id)).rejects.toThrow(/online/);
    const hb = await live.heartbeat(b);
    expect(hb).toEqual({ liveInvites: [] });
  });
});

describe("live trivia duel", () => {
  it("both see the same question at the same time; answers reveal together; best of 5", async () => {
    await db.question.updateMany({ where: { NOT: { id: { startsWith: tag } } }, data: { active: false } });
    try {
      for (let i = 0; i < 12; i++)
        await db.question.create({ data: { id: `${tag}-q${i}`, category: "c1", difficulty: "easy", prompt: `Live prompt ${i}`, shuffleKey: `${tag}-${i}`, answers: { create: [{ canonical: "Apple", aliases: [], seedPopularity: 0.6, tier: "common" }, { canonical: "Durian", aliases: [], seedPopularity: 0.01, tier: "epic" }] } } });
      const a = await makeCharacter("WIZARD", 100), b = await makeCharacter("WARRIOR", 100);
      const { id } = await live.inviteLive(a, b.id);
      expect((await live.heartbeat(b)).liveInvites.map((x) => x.id)).toContain(id);
      expect((await live.liveTriviaState(a, id)).phase).toBe("invited");
      await arena.respond(b, id, true);
      let t = Date.now();
      const s0 = await live.liveTriviaState(a, id, new Date(t));
      expect(s0.phase).toBe("countdown");
      for (let r = 0; r < 5; r++) {
        t += LIVE.countdownMs + 100;
        const qa = await live.liveTriviaState(a, id, new Date(t));
        const qb = await live.liveTriviaState(b, id, new Date(t));
        expect(qa.phase).toBe("question");
        expect(qa.prompt).toBe(qb.prompt);
        expect((await live.answerLive(a, id, r, "banana", new Date(t + 500))).retry).toBe(true);
        await live.answerLive(a, id, r, "durian", new Date(t + 1000));
        expect((await live.liveTriviaState(b, id, new Date(t + 1100))).foeAnswered).toBe(true);
        if (r < 4) await live.answerLive(b, id, r, "apple", new Date(t + 2000)); // last round: b times out
        t += r < 4 ? 2000 : 25_000;
        const rev = await live.liveTriviaState(b, id, new Date(t));
        expect(rev.phase).toBe("reveal");
        expect(rev.revealed[r].theirs?.answer).toBe("Durian");
        t += LIVE.revealMs;
      }
      const end = await live.liveTriviaState(a, id, new Date(t + 10));
      expect(end.phase).toBe("done");
      expect(end.winner).toBe("me");
      expect(end.score).toEqual({ me: 5, foe: 0 });
      // no Essence (or loot) for winning any more
      expect((await db.character.findUniqueOrThrow({ where: { id: a.id } })).essence).toBe(100);
      expect(await db.item.count({ where: { characterId: a.id } })).toBe(0);
      // rematch needs both
      expect((await live.rematchLive(a, id)).rematchId).toBeNull();
      const r2 = await live.rematchLive(b, id);
      expect(r2.rematchId).toBeTruthy();
    } finally {
      await db.question.updateMany({ data: { active: true } });
    }
  });
});
