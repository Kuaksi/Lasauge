/**
 * The raid: ONE boss with one shared HP bar for everyone. It stays until the group kills it — no deadline.
 * The only way to hit it is the daily quest: every correct answer strikes it, and rarer answers hit harder
 * (a fixed amount per rarity, see STRIKE_DAMAGE). When it dies, everyone who hit it gets its reward and the
 * next boss in RAID_QUEUE arrives.
 */
import { TIER_BY_ID, type Tier } from "@/lib/game/config";

export const RAID = {
  /** heroes who finished a quest in the last N days count as active (sizes a new boss's HP) */
  activeDays: 7,
  /** shared HP per active hero: about a day and a half of everyone's answers */
  hpPerPlayer: 3_000,
  /** minimum HP so a tiny group still has a real boss */
  minHp: 10_000,
} as const;

/** Damage of one correct answer, by its rarity: 10× its quest points (Common 100 … Mythic 1,000). */
export const STRIKE_DAMAGE: Record<Tier, number> = Object.fromEntries(
  (Object.keys(TIER_BY_ID) as Tier[]).map((t) => [t, TIER_BY_ID[t].points * 10]),
) as Record<Tier, number>;

/** What everyone who hit a boss gets when it dies. */
export type RaidReward = { kind: "pet"; id: string } | { kind: "cosmetic"; id: string };

export interface RaidBossDef {
  id: string;
  name: string;
  /** monster sprite id (public/sprites/monsters/<sprite>.png) */
  sprite: string;
  intro: string;
  /** cosmetic title for everyone who hit it */
  exclusive: string;
}

/** The classic raid bosses. Each joins everyone who helped kill it as a Mythic pet (pet id `raid-<id>`). */
export const RAID_BOSSES: RaidBossDef[] = [
  { id: "lagspike", name: "Lord Lagspike", sprite: "raid-lagspike", intro: "Lord Lagspike rises from a field of frozen frames. Answer fast — he feeds on lag!", exclusive: "Lagspike Breaker" },
  { id: "patchlich", name: "The Patch Note Lich", sprite: "raid-patchlich", intro: "The Patch Note Lich rewrites the rules. Rare answers cut through its spells!", exclusive: "Patch Reverter" },
  { id: "mimic", name: "Mega Mimic", sprite: "raid-mimic", intro: "That's not a treasure chest. MEGA MIMIC bites back!", exclusive: "Chest Opener" },
  { id: "respawn", name: "The Final Respawn", sprite: "raid-respawn", intro: "The Final Respawn never stays down for long. Hit it with everything you know!", exclusive: "Respawn Denier" },
];

/** Event bosses with their own reward pet (Mythic grade for everyone who hit it). */
export interface EventBossDef extends RaidBossDef {
  rewardPet: { id: string; name: string; sprite: string; blurb: string };
}
export const EVENT_BOSSES: EventBossDef[] = [
  {
    id: "carnage",
    name: "Carnage",
    sprite: "raid-carnage",
    intro: "A red symbiote crawls out of the sewers. CARNAGE is loose — answer the daily quest to tear it apart! Everyone who hits it gets Venom as a pet.",
    exclusive: "Carnage Wrangler",
    rewardPet: { id: "pet-venom", name: "Venom", sprite: "pet-venom", blurb: "We are Venom! Reward for everyone who fought Carnage." },
  },
];

/** Gundam set: each Zeon suit drops one piece of the Gundam cosmetic set (lib/gear/uniques.ts RAID_COSMETICS). */
export const GUNDAM_BOSSES: (RaidBossDef & { cosmetic: string })[] = [
  { id: "zaku", name: "Zaku II", sprite: "raid-zaku", cosmetic: "gundam-helmet", intro: "A Zaku II drops from orbit, mono-eye sweeping the square. Shoot it down for the V-Fin Gundam Helmet!", exclusive: "Newtype" },
  { id: "char-zaku", name: "Char's Zaku", sprite: "raid-char-zaku", cosmetic: "gundam-chest", intro: "A red Zaku moves three times faster than the others. The Red Comet is here! Down it for the Gundam Chestplate.", exclusive: "Newtype" },
  { id: "gouf", name: "Gouf", sprite: "raid-gouf", cosmetic: "gundam-gloves", intro: "A blue Gouf cracks its heat rod. Beat it for the Gundam Gauntlets!", exclusive: "Newtype" },
  { id: "dom", name: "Dom", sprite: "raid-dom", cosmetic: "gundam-belt", intro: "Three Doms hover in a Jet Stream Attack! Beat them for the Gundam V-Waist.", exclusive: "Newtype" },
  { id: "acguy", name: "Acguy", sprite: "raid-acguy", cosmetic: "gundam-pants", intro: "An Acguy waddles out of the river. It looks friendly. It is not. Beat it for the Gundam Leg Armor!", exclusive: "Newtype" },
  { id: "gelgoog", name: "Gelgoog", sprite: "raid-gelgoog", cosmetic: "gundam-boots", intro: "A crimson Gelgoog spins its beam naginata. Beat it for the Gundam Thruster Feet!", exclusive: "Newtype" },
  { id: "zeong", name: "Zeong", sprite: "raid-zeong", cosmetic: "gundam-aura", intro: "The legless Zeong rises over A Baoa Qu. 'Legs are just decorations!' Beat it for the Psycho-Frame Core and its Newtype Aura!", exclusive: "Newtype" },
];

export interface QueuedBoss {
  boss: RaidBossDef;
  reward: RaidReward;
}

/**
 * Boss order: Carnage (already in progress when the raid changed), the rest of the Gundam set (the Zaku II
 * helmet was already handed out), then the classic bosses as pets, round and round.
 */
const QUEUE_HEAD: QueuedBoss[] = [
  { boss: EVENT_BOSSES[0], reward: { kind: "pet", id: EVENT_BOSSES[0].rewardPet.id } },
  ...GUNDAM_BOSSES.slice(1).map((b) => ({ boss: b, reward: { kind: "cosmetic" as const, id: b.cosmetic } })),
];
const QUEUE_LOOP: QueuedBoss[] = RAID_BOSSES.map((b) => ({ boss: b, reward: { kind: "pet" as const, id: `raid-${b.id}` } }));

/** The n-th raid boss (1-based). */
export function queuedBoss(n: number): QueuedBoss {
  if (n <= QUEUE_HEAD.length) return QUEUE_HEAD[Math.max(0, n - 1)];
  return QUEUE_LOOP[(n - QUEUE_HEAD.length - 1) % QUEUE_LOOP.length];
}
export const RAID_QUEUE_HEAD_LENGTH = QUEUE_HEAD.length;

export const ALL_RAID_BOSSES: RaidBossDef[] = [...RAID_BOSSES, ...EVENT_BOSSES, ...GUNDAM_BOSSES];
export const raidBossById = (id: string): RaidBossDef => ALL_RAID_BOSSES.find((b) => b.id === id) ?? RAID_BOSSES[0];

/** Shared HP for a new boss. */
export const raidHpFor = (activePlayers: number) => Math.max(RAID.minHp, activePlayers * RAID.hpPerPlayer);
