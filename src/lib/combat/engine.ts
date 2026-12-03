/**
 * Deterministic TURN-BASED boss battle engine (pure TypeScript, no DOM).
 * Each round: the hero takes an action (attack, skill, defend, potion), the hunter's pet strikes, then the
 * boss takes its turn. Bosses telegraph big attacks one turn ahead. Haste can grant an extra hero turn.
 * The client records the hero's actions in order; the server replays the same seed + actions with the
 * player's SERVER-SIDE stats and only grants rewards if the replay also wins.
 */
import type { ClassId } from "@/lib/character/classes";
import { createRng, type Rng } from "./rng";
import type { EnemySpec, StageSpec } from "./stages";
import type { CombatStats } from "./stats";
import { damageReduction } from "./stats";
import { ABILITIES, type AbilityDef, type AbilityOp, type BuffId } from "./abilities";
import { CLASS_TRAITS, controlChance } from "./traits";

export const MAX_TURNS = 60;
export const POTIONS_PER_FIGHT = 3;
const POTION_HEAL = 0.35;
const DEFEND_REDUCTION = 0.5;
const DEFEND_VS_CHARGED = 0.25;

export type Action = "attack" | "s0" | "s1" | "s2" | "s3" | "defend" | "potion" | "trivia";
export const ACTIONS: Action[] = ["attack", "s0", "s1", "s2", "s3", "defend", "potion"];
/** The hero's actions in order — that's the whole input log. */
export type InputLog = Action[];
export type { DamageKind } from "./abilities";
import type { DamageKind } from "./abilities";

export interface HeroProfile {
  name: string;
  cls: ClassId;
  level: number;
  stats: CombatStats;
  /** abilities taken into battle (slots s0–s3), ids from ABILITIES */
  abilities: string[];
  /** extra damage per spec id from the talent tree */
  specDmg: Record<string, number>;
  uniqueEffects: string[];
  /** companion pets brought to the fight (max 3) */
  pets: { id: string; name: string; sprite: string; strike: number; grade?: string; /** × strike in boss fights */ bossStrike?: number }[];
  /** campaign fights: the Trivia Strike action is available */
  triviaStrike?: boolean;
  /** hit multipliers the server granted for each Trivia Strike, in order (from the answers' rarity) */
  triviaMults?: number[];
}

/**
 * Trivia Strike: answer a question mid-fight; the rarer your answer, the harder the hit (× attack).
 * A wrong or late answer is a weak swing. Usable every `cooldown` turns, `max` times per fight.
 */
export const TRIVIA_STRIKE = {
  cooldown: 4,
  max: 3,
  miss: 0.6,
  mult: { common: 1.6, uncommon: 2, rare: 2.6, epic: 3.4, legendary: 4.5, mythic: 6, lasauge: 6 } as Record<string, number>,
  timerMs: 15_000,
} as const;

/** Ability definitions for a profile's loadout (UI + engine). */
export function loadoutDefs(profile: Pick<HeroProfile, "abilities">): AbilityDef[] {
  return profile.abilities.map((id) => ABILITIES[id]).filter(Boolean);
}

export type BattleEvent =
  | { t: "turn"; who: "hero" | "boss"; turn: number; extra?: boolean }
  | { t: "action"; action: Action; name: string }
  | { t: "dmg"; target: "hero" | "boss"; amount: number; crit: boolean; source: string; dot?: boolean }
  | { t: "heal"; target: "hero"; amount: number }
  | { t: "shield"; amount: number }
  | { t: "defend" }
  | { t: "dodge"; target: "hero" }
  | { t: "attack"; source: "boss" | "pet" | "hero" }
  | { t: "charge"; kind: ChargeKind; name: string }
  | { t: "unleash"; kind: ChargeKind }
  | { t: "interrupt" }
  | { t: "stunned"; target: "hero" | "boss" }
  | { t: "banner"; text: string }
  | { t: "death"; target: "boss" | "hero" }
  | { t: "revive" }
  | { t: "weakness"; kind: DamageKind }
  | { t: "end"; result: "win" | "loss" };

export type ChargeKind = "breath" | "root" | "slam";
const CHARGE_MULT: Record<ChargeKind, number> = { breath: 3.2, slam: 2.2, root: 1 };
const CHARGE_TEXT: Record<ChargeKind, string> = {
  breath: "inhales deeply… LAG BREATH next turn!",
  slam: "rears up for a CRUSHING SLAM next turn!",
  root: "summons roots… you'll be ROOTED next turn!",
};

export interface BossState {
  spec: EnemySpec;
  hp: number;
  maxHp: number;
  slowTurns: number;
  stunTurns: number;
  poisonTurns: number;
  poisonDmg: number;
  enraged: boolean;
  revived: boolean;
  charging: ChargeKind | null;
  turnsToCharge: number;
}

export interface HeroState {
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  shield: number;
  /** turns until each skill is ready (0 = ready) */
  cooldowns: number[];
  potions: number;
  defending: boolean;
  stunned: boolean;
  buffs: Record<BuffId, number>;
  spells: number;
  secondWindUsed: boolean;
  /** Mythic "Revive once" already used */
  reviveUsed: boolean;
  /** hero has landed a hit this fight (for "first attack always crits") */
  firstHitDone: boolean;
}

export class Battle {
  readonly rng: Rng;
  turn = 1;
  hero: HeroState;
  boss: BossState;
  weakness: DamageKind | null = null;
  result: "win" | "loss" | null = null;
  readonly skills: AbilityDef[];

  constructor(readonly seed: number, readonly stage: StageSpec, readonly profile: HeroProfile) {
    this.rng = createRng(seed);
    const s = profile.stats;
    this.skills = loadoutDefs(profile);
    this.hero = {
      hp: s.hp,
      maxHp: s.hp,
      mp: s.mp,
      maxMp: s.mp,
      shield: 0,
      cooldowns: [0, 0, 0, 0],
      potions: POTIONS_PER_FIGHT + (profile.uniqueEffects.includes("+1 potion per fight") ? 1 : 0),
      defending: false,
      stunned: false,
      buffs: { guard: 0, dodge: 0, damageUp: 0, allCrit: 0, petFrenzy: 0, regen: 0 },
      spells: 0,
      secondWindUsed: false,
      reviveUsed: false,
      firstHitDone: false,
    };
    const e = stage.enemies[0];
    this.boss = {
      spec: e,
      hp: e.hp,
      maxHp: e.hp,
      slowTurns: 0,
      stunTurns: 0,
      poisonTurns: 0,
      poisonDmg: 0,
      enraged: false,
      revived: false,
      charging: null,
      turnsToCharge: e.mechanic === "breath" || e.mechanic === "root" ? 3 : 4,
    };
    if (e.mechanic === "weakness") this.weakness = "physical";
  }

  get over() {
    return this.result !== null;
  }

  private has(effect: string) {
    return this.profile.uniqueEffects.includes(effect);
  }

  manaCost(i: number) {
    return this.skills[i]?.mana ?? 0;
  }

  cooldownTurns(i: number) {
    return Math.max(1, Math.round(this.skills[i].cd / (1 + this.profile.stats.hastePct * 0.5)));
  }

  /** Trivia Strikes used so far and the turn of the last one */
  triviaUsed = 0;
  private lastTriviaTurn = -99;
  /** turns until Trivia Strike is ready again (0 = ready) */
  triviaCooldown(): number {
    return Math.max(0, TRIVIA_STRIKE.cooldown - (this.turn - this.lastTriviaTurn));
  }

  canUse(a: Action): boolean {
    if (this.over) return false;
    if (a === "attack" || a === "defend") return true;
    if (a === "trivia") return !!this.profile.triviaStrike && this.triviaUsed < TRIVIA_STRIKE.max && this.triviaCooldown() === 0;
    if (a === "potion") return this.hero.potions > 0 && this.hero.hp < this.hero.maxHp;
    const i = Number(a[1]);
    if (!this.skills[i]) return false;
    return this.hero.cooldowns[i] === 0 && this.hero.mp >= this.manaCost(i);
  }

  // ───────────── damage helpers ─────────────

  private hit(mult: number, kind: DamageKind, source: string, out: BattleEvent[], opts: { critBonus?: number; forceCrit?: boolean; ignoreArmor?: boolean; dot?: boolean } = {}) {
    const b = this.boss;
    if (b.hp <= 0) return 0;
    const s = this.profile.stats;
    let dmg = s.attack * mult * (0.9 + this.rng() * 0.2);
    let crit = !!opts.forceCrit || this.hero.buffs.allCrit > 0 || this.rng() < s.critChance + (opts.critBonus ?? 0);
    if (!opts.dot && !this.hero.firstHitDone) {
      this.hero.firstHitDone = true;
      if (this.has("Your first attack each fight always crits")) crit = true;
    }
    if (opts.dot) crit = false;
    if (crit) dmg *= s.critMult;
    if (this.hero.buffs.damageUp > 0) dmg *= 1.4;
    if (this.profile.cls === "rogue" && (b.slowTurns > 0 || b.poisonTurns > 0)) dmg *= 1.2; // Opportunist
    if (this.weakness) dmg *= kind === this.weakness ? 1.5 : 0.6;
    if (!opts.ignoreArmor) dmg *= 1 - damageReduction(b.spec.armor * (1 - CLASS_TRAITS[this.profile.cls].armorPen), this.profile.level);
    const amount = Math.max(1, Math.round(dmg));
    b.hp -= amount;
    out.push({ t: "dmg", target: "boss", amount, crit, source, dot: opts.dot });
    if (this.has("Heal for 8% of damage dealt") && this.hero.hp > 0) this.heal(amount * 0.08, out);
    if (b.hp <= 0) this.bossDown(out);
    return amount;
  }

  private bossDown(out: BattleEvent[]) {
    const b = this.boss;
    if (b.spec.mechanic === "revive" && !b.revived) {
      b.revived = true;
      b.hp = Math.round(b.maxHp * 0.5);
      b.enraged = true;
      b.charging = null;
      out.push({ t: "death", target: "boss" });
      out.push({ t: "revive" });
      out.push({ t: "banner", text: `${b.spec.def.name} rises again, enraged!` });
      return;
    }
    b.hp = 0;
    out.push({ t: "death", target: "boss" });
  }

  private heal(amount: number, out: BattleEvent[]) {
    const h = this.hero;
    const real = Math.max(0, Math.min(h.maxHp - h.hp, Math.round(amount)));
    h.hp += real;
    if (real > 0) out.push({ t: "heal", target: "hero", amount: real });
    if (this.profile.cls === "shaman" && amount > 0) {
      const sh = Math.round(amount * 0.3);
      h.shield = Math.min(h.maxHp * 0.5, h.shield + sh); // Ancestral Guard
      out.push({ t: "shield", amount: sh });
    }
  }

  private hurtHero(mult: number, out: BattleEvent[], source: string, charged = false) {
    const h = this.hero;
    const b = this.boss;
    if (h.buffs.dodge > 0 && this.rng() < 0.8) return void out.push({ t: "dodge", target: "hero" });
    const trait = CLASS_TRAITS[this.profile.cls];
    if (trait.dodge && this.rng() < trait.dodge) return void out.push({ t: "dodge", target: "hero" });
    let dmg = b.spec.attack * mult * (0.9 + this.rng() * 0.2) * (b.enraged ? 1.5 : 1) * (b.slowTurns > 0 ? 0.7 : 1);
    dmg *= (1 - damageReduction(this.profile.stats.armor, b.spec.level)) * trait.damageTaken;
    if (h.defending) dmg *= charged ? DEFEND_VS_CHARGED : DEFEND_REDUCTION;
    if (charged && this.has("Take 30% less damage from charged attacks")) dmg *= 0.7;
    if (h.buffs.guard > 0) {
      dmg *= 0.4;
      if (this.has("Shield Wall reflects damage")) this.hit(0.5, "physical", "reflect", out);
    }
    let amount = Math.max(1, Math.round(dmg));
    if (h.shield > 0) {
      const absorbed = Math.min(h.shield, amount);
      h.shield -= absorbed;
      amount -= absorbed;
    }
    h.hp -= amount;
    out.push({ t: "dmg", target: "hero", amount, crit: false, source });
    if (h.hp <= 0 && !h.reviveUsed && this.has("Revive once with 30% HP")) {
      h.reviveUsed = true;
      h.hp = Math.round(h.maxHp * 0.3);
      out.push({ t: "heal", target: "hero", amount: h.hp });
      out.push({ t: "banner", text: "Extra life!" });
      return;
    }
    if (this.profile.cls === "warrior" && !h.secondWindUsed && h.hp > 0 && h.hp < h.maxHp * 0.3) {
      h.secondWindUsed = true;
      this.heal(h.maxHp * 0.25, out);
      out.push({ t: "banner", text: "Second Wind!" });
    }
  }

  // ───────────── hero actions ─────────────

  /** The ability's ops with Mythic/set effects applied. */
  private opsFor(ab: AbilityDef): AbilityOp[] {
    const ops = ab.ops.map((o) => ({ ...o })) as AbilityOp[];
    const patchHit = (f: (o: Extract<AbilityOp, { op: "hit" }>) => void) => ops.forEach((o) => o.op === "hit" && f(o));
    switch (ab.id) {
      case "fireball":
        if (this.has("Fireball chains to 1 extra target")) ops.push({ op: "hit", mult: 1.2 });
        break;
      case "frost-nova":
        if (this.has("Frost Nova also deals heavy damage")) patchHit((o) => (o.mult = 2.5));
        break;
      case "arcane-barrage":
        if (this.has("Arcane Barrage fires 2 extra bolts")) patchHit((o) => (o.times = (o.times ?? 1) + 2));
        break;
      case "backstab":
        if (this.has("Backstab always crits")) patchHit((o) => (o.critBonus = 1));
        break;
      case "smoke-bomb":
        if (this.has("Smoke Bomb lasts twice as long")) ops.forEach((o) => o.op === "buff" && (o.turns *= 2));
        break;
      case "cleave":
        if (this.has("Cleave hits twice")) patchHit((o) => (o.times = (o.times ?? 1) * 2));
        break;
      case "battle-cry":
        if (this.has("Battle Cry heals 15% HP")) ops.push({ op: "heal", pct: 0.15 });
        break;
      case "chain-lightning":
        if (this.has("Chain Lightning jumps 2 extra times")) patchHit((o) => (o.times = (o.times ?? 1) + 2));
        break;
      case "earthbind":
        if (this.has("Earthbind also stuns")) ops.unshift({ op: "stun", turns: 1 });
        break;
      case "aimed-shot":
        if (this.has("Aimed Shot ignores armor")) patchHit((o) => (o.ignoreArmor = true));
        break;
      case "multi-shot":
        if (this.has("Multi-Shot fires twice")) patchHit((o) => (o.times = (o.times ?? 1) * 2));
        break;
    }
    if (this.has("Poison stacks twice as fast")) ops.forEach((o) => o.op === "dot" && (o.mult *= 2));
    return ops;
  }

  private cast(i: number, out: BattleEvent[]) {
    const h = this.hero;
    const b = this.boss;
    const ab = this.skills[i];
    h.mp -= this.manaCost(i);
    h.cooldowns[i] = this.cooldownTurns(i) + 1; // +1 because the end of this round ticks once
    out.push({ t: "action", action: `s${i}` as Action, name: ab.name });
    const power = 1 + (this.profile.specDmg[ab.spec] ?? 0);
    let forceCrit = false;
    if (this.profile.cls === "wizard") {
      h.spells++;
      if (h.spells % 4 === 0) forceCrit = true; // Mana Surge
    }
    let dealt = 0;
    const trait = CLASS_TRAITS[this.profile.cls];
    const ops = this.opsFor(ab);
    // Static Shock (shaman): damaging abilities may stun
    if (trait.shock && ops.some((o) => o.op === "hit")) ops.push({ op: "proc", chance: trait.shock, label: "⚡ Static Shock!", then: { op: "stun", turns: 1 } });
    for (let o of ops) {
      if (o.op === "proc") {
        if (this.rng() >= o.chance * trait.procMult) continue;
        // stuns/freezes are resisted by higher-level bosses
        if (o.then.op === "stun" && (b.hp <= 0 || this.rng() >= controlChance(b.spec.level, b.spec.isBoss && this.stage.isBoss))) continue;
        out.push({ t: "banner", text: o.label });
        o = o.then;
        if (o.op === "stun") {
          b.stunTurns = Math.max(b.stunTurns, o.turns);
          out.push({ t: "stunned", target: "boss" });
          continue;
        }
      }
      switch (o.op) {
        case "hit": {
          let mult = o.mult * power;
          if (o.execute && b.hp < b.maxHp * 0.35) mult *= 2;
          if (o.vsSlowed && b.slowTurns > 0) mult *= 2;
          for (let k = 0; k < (o.times ?? 1); k++) {
            dealt += this.hit(mult, ab.kind, ab.name, out, { critBonus: o.critBonus, ignoreArmor: o.ignoreArmor, forceCrit: forceCrit && k === 0 });
            mult *= o.decay ?? 1;
          }
          break;
        }
        case "dot":
          // the strongest poison/burn wins; stacking refreshes the duration
          b.poisonDmg = Math.max(b.poisonTurns > 0 ? b.poisonDmg : 0, o.mult * power);
          b.poisonTurns = Math.max(b.poisonTurns, o.turns);
          break;
        case "slow":
          b.slowTurns = Math.max(b.slowTurns, o.turns);
          break;
        case "stun":
          if (b.hp > 0 && this.rng() < controlChance(b.spec.level, b.spec.isBoss && this.stage.isBoss)) {
            b.stunTurns = Math.max(b.stunTurns, o.turns);
            out.push({ t: "stunned", target: "boss" });
          } else if (b.hp > 0) out.push({ t: "banner", text: `${b.spec.def.name} resists!` });
          break;
        case "interrupt":
          if (b.charging && b.charging !== "slam") {
            b.charging = null;
            out.push({ t: "interrupt" });
          }
          break;
        case "buff":
          h.buffs[o.buff] = Math.max(h.buffs[o.buff], o.turns + 1);
          if (o.buff === "dodge") out.push({ t: "banner", text: "Vanished!" });
          break;
        case "heal":
          this.heal(h.maxHp * o.pct, out);
          break;
        case "lifesteal":
          this.heal(dealt * o.pct, out);
          break;
        case "shield": {
          const amount = Math.round(h.maxHp * o.pct);
          h.shield = Math.min(h.maxHp, h.shield + amount);
          out.push({ t: "shield", amount });
          break;
        }
        case "mana":
          h.mp = Math.min(h.maxMp, h.mp + h.maxMp * o.pct);
          break;
      }
    }
  }

  private heroAction(a: Action, out: BattleEvent[]) {
    const h = this.hero;
    if (!this.canUse(a)) a = "attack"; // invalid choices become a basic attack (deterministic on replay)
    if (a === "attack") {
      out.push({ t: "action", action: "attack", name: "Attack" });
      out.push({ t: "attack", source: "hero" });
      this.hit(1.2, this.profile.cls === "wizard" || this.profile.cls === "shaman" ? "magic" : "physical", "Attack", out);
    } else if (a === "defend") {
      h.defending = true;
      h.mp = Math.min(h.maxMp, h.mp + h.maxMp * 0.1);
      out.push({ t: "action", action: "defend", name: "Defend" });
      out.push({ t: "defend" });
    } else if (a === "trivia") {
      // the multiplier comes from the server's grading of the answer (same list on client and replay)
      const mult = this.profile.triviaMults?.[this.triviaUsed] ?? TRIVIA_STRIKE.miss;
      this.triviaUsed++;
      this.lastTriviaTurn = this.turn;
      out.push({ t: "action", action: "trivia", name: "Trivia Strike" });
      out.push({ t: "attack", source: "hero" });
      if (mult >= 3.4) out.push({ t: "banner", text: mult >= 6 ? "MYTHIC KNOWLEDGE STRIKE!" : "Brilliant answer! Massive hit!" });
      this.hit(mult, this.profile.cls === "wizard" || this.profile.cls === "shaman" ? "magic" : "physical", "Trivia Strike", out, mult >= 4.5 ? { critBonus: 0.25 } : {});
    } else if (a === "potion") {
      h.potions--;
      out.push({ t: "action", action: "potion", name: "Potion" });
      this.heal(h.maxHp * POTION_HEAL * (this.has("Potions heal twice as much") ? 2 : 1), out);
    } else this.cast(Number(a[1]), out);
  }

  private petTurn(out: BattleEvent[]) {
    if (this.boss.hp <= 0) return;
    const frenzy = this.hero.buffs.petFrenzy > 0;
    const hits = (frenzy ? 2 : 1) * (this.has("Pet attacks twice") ? 2 : 1);
    // Hunters always fight beside their class companion; captured monster pets join every class.
    const strikes = this.profile.pets.map((p) => p.strike * (this.stage.isBoss && p.bossStrike ? p.bossStrike : 1));
    if (this.profile.cls === "hunter") strikes.unshift(0.45 * (1 + this.profile.level * 0.02));
    for (const strike of strikes) {
      if (this.boss.hp <= 0) return;
      out.push({ t: "attack", source: "pet" });
      for (let k = 0; k < hits; k++) this.hit(strike, "physical", "pet", out);
    }
  }

  private bossTurn(out: BattleEvent[]) {
    const b = this.boss;
    const h = this.hero;
    out.push({ t: "turn", who: "boss", turn: this.turn });
    if (b.poisonTurns > 0) {
      this.hit(b.poisonDmg, "physical", "Poison", out, { dot: true });
      b.poisonTurns--;
      if (b.hp <= 0) return;
    }
    if (b.spec.mechanic === "enrage" && !b.enraged && b.hp <= b.maxHp / 2) {
      b.enraged = true;
      out.push({ t: "banner", text: `${b.spec.def.name} is ENRAGED!` });
    }
    if (b.spec.mechanic === "weakness" && this.turn % 3 === 0) {
      this.weakness = this.weakness === "physical" ? "magic" : "physical";
      out.push({ t: "weakness", kind: this.weakness });
    }
    if (b.stunTurns > 0) {
      b.stunTurns--;
      out.push({ t: "stunned", target: "boss" });
      return;
    }
    if (b.charging) {
      const kind = b.charging;
      b.charging = null;
      out.push({ t: "unleash", kind });
      if (kind === "root") {
        if (h.defending || h.buffs.dodge > 0) out.push({ t: "dodge", target: "hero" });
        else {
          h.stunned = true;
          out.push({ t: "stunned", target: "hero" });
          this.hurtHero(0.6, out, "root", true);
        }
      } else if (kind === "breath" && h.buffs.petFrenzy > 0) {
        out.push({ t: "banner", text: "Your pet takes the breath!" });
      } else this.hurtHero(CHARGE_MULT[kind], out, kind, true);
      return;
    }
    b.turnsToCharge--;
    if (b.turnsToCharge <= 0) {
      const kind: ChargeKind = b.spec.mechanic === "breath" ? "breath" : b.spec.mechanic === "root" ? "root" : "slam";
      b.charging = kind;
      b.turnsToCharge = kind === "slam" ? 4 : 3;
      out.push({ t: "charge", kind, name: b.spec.def.name });
      out.push({ t: "banner", text: `${b.spec.def.name} ${CHARGE_TEXT[kind]}` });
      return;
    }
    out.push({ t: "attack", source: "boss" });
    this.hurtHero(1, out, "boss");
  }

  private endRound(out: BattleEvent[]) {
    const h = this.hero;
    const b = this.boss;
    if (h.buffs.regen > 0 && h.hp > 0) this.heal(h.maxHp * 0.1 * (this.has("Healing Totem heals twice as fast") ? 2 : 1), out);
    for (const k of Object.keys(h.buffs) as (keyof HeroState["buffs"])[]) if (h.buffs[k] > 0) h.buffs[k]--;
    h.cooldowns = h.cooldowns.map((c) => Math.max(0, c - 1));
    h.mp = Math.min(h.maxMp, h.mp + h.maxMp * 0.06 + 2);
    h.defending = false;
    if (b.slowTurns > 0) b.slowTurns--;
    this.turn++;
  }

  private checkEnd(out: BattleEvent[]): boolean {
    if (this.boss.hp <= 0) this.result = "win";
    else if (this.hero.hp <= 0) {
      this.result = "loss";
      out.push({ t: "death", target: "hero" });
    } else if (this.turn > (this.stage.turnLimit ?? MAX_TURNS)) this.result = "loss";
    if (this.result) out.push({ t: "end", result: this.result });
    return !!this.result;
  }

  /** Play one full round with the hero's chosen action. */
  act(action: Action): BattleEvent[] {
    const out: BattleEvent[] = [];
    if (this.over) return out;
    const h = this.hero;
    out.push({ t: "turn", who: "hero", turn: this.turn });
    if (h.stunned) {
      h.stunned = false;
      out.push({ t: "stunned", target: "hero" });
    } else {
      this.heroAction(action, out);
      if (this.checkEnd(out)) return out;
      // Haste: chance of an immediate extra attack.
      if (this.rng() < this.profile.stats.hastePct * 0.4) {
        out.push({ t: "turn", who: "hero", turn: this.turn, extra: true });
        out.push({ t: "banner", text: "Haste! Extra attack!" });
        this.heroAction("attack", out);
        if (this.checkEnd(out)) return out;
      }
    }
    this.petTurn(out);
    if (this.checkEnd(out)) return out;
    this.bossTurn(out);
    if (this.checkEnd(out)) return out;
    this.endRound(out);
    this.checkEnd(out);
    return out;
  }
}

/** Replay a whole fight from the hero's action list (server verification and tests). */
export function replay(seed: number, stage: StageSpec, profile: HeroProfile, actions: InputLog): { result: "win" | "loss"; turns: number; hpLeft: number } {
  const b = new Battle(seed, stage, profile);
  let i = 0;
  while (!b.over && i < actions.length) b.act(actions[i++]);
  // Running out of recorded actions before the end means the fight wasn't finished: a loss.
  return { result: b.result ?? "loss", turns: b.turn, hpLeft: b.hero.hp };
}

/** A sensible player policy (balance sim + tests): answer charges, heal when low, use the strongest ready skill. */
export function choose(b: Battle): Action {
  const slots = b.skills.map((s, i) => ({ s, a: `s${i}` as Action }));
  if (b.boss.charging) {
    const charging = b.boss.charging;
    const c = slots.find(({ s, a }) => s.counter && (s.counter !== "interrupt" || charging !== "slam") && (s.counter !== "taunt" || charging === "breath") && b.canUse(a));
    return c ? c.a : "defend";
  }
  if (b.hero.hp < b.hero.maxHp * 0.4) {
    const heal = slots.find(({ s, a }) => s.ops.some((o) => o.op === "heal" && o.pct >= 0.25) && b.canUse(a));
    if (heal) return heal.a;
    if (b.canUse("potion")) return "potion";
  }
  // strongest ready ability first, keeping counters for charges
  const value = (s: AbilityDef) => s.ops.reduce((v, o) => v + (o.op === "hit" ? o.mult * (o.times ?? 1) : o.op === "dot" ? o.mult * o.turns : o.op === "buff" && o.buff !== "guard" && o.buff !== "dodge" ? 1.5 : 0), 0) / Math.max(1, s.cd);
  const ready = slots.filter(({ s, a }) => !s.counter && b.canUse(a)).sort((x, y) => value(y.s) - value(x.s));
  return ready[0]?.a ?? "attack";
}

export function autoPlay(seed: number, stage: StageSpec, profile: HeroProfile): { result: "win" | "loss"; turns: number; inputs: InputLog } {
  const b = new Battle(seed, stage, profile);
  const inputs: InputLog = [];
  while (!b.over) {
    const a = choose(b);
    inputs.push(a);
    b.act(a);
  }
  return { result: b.result!, turns: b.turn, inputs };
}
