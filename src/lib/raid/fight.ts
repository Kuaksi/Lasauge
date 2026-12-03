/**
 * Raid fight setup — pure, shared by the client (to play) and the server (to replay and verify).
 * A raid fight is a normal turn-based battle against the raid boss with a turn limit. The boss can't be
 * killed in one fight (its fight HP is effectively endless); the damage dealt comes off the shared HP bar.
 */
import type { HeroProfile } from "@/lib/combat/engine";
import { TOTAL_STAGES, stageSpec, type StageSpec } from "@/lib/combat/stages";
import { RAID, RAID_PHASES, eventBossById, raidBossById, type SupportKind } from "./config";

export const FIGHT_HP = 1e12;

export interface RaidSetup {
  bossId: string;
  phase: number;
  buffs: SupportKind[];
  /** campaign stage whose enemy strength the boss uses (the hero's frontier) */
  tierStage: number;
  /** turns per fight (default RAID.turnLimit; daily raid fights are longer) */
  turnLimit?: number;
}

export function raidStage(setup: RaidSetup): StageSpec {
  const boss = raidBossById(setup.bossId);
  // event bosses can be fixed to a weak campaign stage (Carnage fights like the stage-1 Green Slime)
  const tier = eventBossById(boss.id)?.tierStage ?? setup.tierStage;
  const base = stageSpec(Math.max(1, Math.min(TOTAL_STAGES, tier)));
  const phase = RAID_PHASES[setup.phase] ?? RAID_PHASES[0];
  const banner = setup.buffs.includes("banner") ? 0.75 : 1;
  const e = base.enemies[0];
  return {
    ...base,
    id: 1000 + setup.phase,
    name: boss.name,
    isBoss: true,
    zone: { ...base.zone, boss: { ...base.zone.boss, intro: boss.intro } },
    turnLimit: setup.turnLimit ?? RAID.turnLimit,
    enemies: [
      {
        ...e,
        key: `raid-${boss.id}`,
        def: { id: boss.id, name: boss.name, sprite: boss.sprite, ...boss.monster },
        hp: FIGHT_HP,
        attack: Math.round(e.attack * 1.1 * boss.monster.atkMult * phase.bossAtk * banner),
        armor: Math.round(e.armor * boss.monster.armorMult),
        isBoss: true,
        mechanic: boss.mechanic === "revive" ? "enrage" : boss.mechanic,
      },
    ],
  };
}

/** The hero's profile with raid phase and support buffs applied. */
export function raidProfile(profile: HeroProfile, setup: RaidSetup): HeroProfile {
  const phase = RAID_PHASES[setup.phase] ?? RAID_PHASES[0];
  const has = (k: SupportKind) => setup.buffs.includes(k);
  const dmg = phase.heroDmg * (has("totem") ? 1.15 : 1) * (has("mark") ? 1.1 : 1);
  const s = profile.stats;
  return {
    ...profile,
    stats: {
      ...s,
      attack: Math.round(s.attack * dmg),
      critChance: Math.min(0.85, s.critChance + (has("expose") ? 0.1 : 0)),
      critMult: s.critMult + phase.critMult,
      hastePct: s.hastePct + (has("overload") ? 0.4 : 0),
    },
  };
}

/** Damage dealt in a finished raid fight. */
export function fightDamage(bossHpLeft: number): number {
  return Math.max(0, Math.round(FIGHT_HP - bossHpLeft));
}
