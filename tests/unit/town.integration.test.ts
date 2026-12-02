/** Live town: players see each other, chat, and ride vehicles they own (needs Postgres). */
import { afterAll, describe, expect, it } from "vitest";

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgresql://lasauge:lasauge@localhost:5432/lasauge_test";

const { db } = await import("@/lib/server/db");
const { townPulse, townSay, townRide, townLeave, cleanChat } = await import("@/lib/server/town");
const { claimMail, inbox } = await import("@/lib/server/mail");

const tag = `tw${Date.now()}`;
afterAll(async () => {
  await db.user.deleteMany({ where: { id: { startsWith: tag } } });
  await db.$disconnect();
});

async function hero(n: string) {
  const user = await db.user.create({ data: { id: `${tag}-${n}`, name: n, email: `${tag}-${n}@x.test`, emailVerified: true } });
  return db.character.create({ data: { userId: user.id, name: `${tag}${n}`, nameKey: `${tag}${n}`.toLowerCase(), class: "WARRIOR", appearance: {}, level: 5 } });
}

describe("live town", () => {
  it("heroes in town see each other at their spot; leaving removes you", async () => {
    const a = await hero("a"), b = await hero("b");
    await townPulse(a, { x: 30, y: 25, look: "side-left", moving: true, since: null });
    const seen = await townPulse(b, { x: 31, y: 26, look: "front", moving: false, since: null });
    const me = seen.players.find((p) => p.id === a.id)!;
    expect(me).toMatchObject({ name: a.name, x: 30, y: 25, look: "side-left", moving: true, riding: null });
    expect(seen.players.some((p) => p.id === b.id)).toBe(false);
    await townLeave(a);
    expect((await townPulse(b, { x: 31, y: 26, look: "front", moving: false, since: null })).players.some((p) => p.id === a.id)).toBe(false);
  });

  it("chat lines reach everyone, newest after `since`", async () => {
    const a = await db.character.findUniqueOrThrow({ where: { nameKey: `${tag}a` } });
    const b = await db.character.findUniqueOrThrow({ where: { nameKey: `${tag}b` } });
    const first = await townPulse(b, { x: 1, y: 1, look: "front", moving: false, since: null });
    const msg = await townSay(a, "  hola   todos \n ");
    expect(msg.text).toBe("hola todos");
    const next = await townPulse(b, { x: 1, y: 1, look: "front", moving: false, since: first.now });
    expect(next.chat.map((m) => m.text)).toContain("hola todos");
    await expect(townSay(a, "   ")).rejects.toThrow(/Type something/);
    expect(cleanChat("x".repeat(500))).toHaveLength(140);
  });

  it("a vehicle letter gives the ride; only owners can ride it, and others see it", async () => {
    const a = await db.character.findUniqueOrThrow({ where: { nameKey: `${tag}a` } });
    const b = await db.character.findUniqueOrThrow({ where: { nameKey: `${tag}b` } });
    await expect(townRide(b, "caponera")).rejects.toThrow(/don't own/);
    const m = await db.mail.create({ data: { characterId: a.id, key: "ride", from: "T", subject: "Ride", body: "Hi", attachment: { kind: "vehicle", id: "caponera" } } });
    expect((await inbox(a)).find((l) => l.id === m.id)!.attachment).toMatchObject({ vehicle: "caponera", name: "Caponera Nicaragüense" });
    const got = await claimMail(a, m.id);
    expect(got).toMatchObject({ items: [], vehicle: { id: "caponera" } });
    const a2 = await db.character.findUniqueOrThrow({ where: { id: a.id } });
    expect(a2.vehicles).toEqual(["caponera"]);
    expect(a2.riding).toBe("caponera"); // hops straight in
    await townPulse(a2, { x: 30, y: 25, look: "front", moving: false, since: null });
    expect((await townPulse(b, { x: 1, y: 1, look: "front", moving: false, since: null })).players.find((p) => p.id === a.id)!.riding).toBe("caponera");
    await townRide(a2, null);
    expect((await db.character.findUniqueOrThrow({ where: { id: a.id } })).riding).toBeNull();
  });
});
