/**
 * Deterministic battle engine (pure TypeScript, no DOM). 10 ticks per second.
 * The client runs it live and records inputs as [tick, action]; the server replays the same seed +
 * inputs with the player's SERVER-SIDE stats and only grants rewards if the replay also wins.
 * Same inputs + same seed + same stats ⇒ identical outcome.
 */
import type { ClassId } from "@/lib/character/classes";
import { createRng, type Rng } from "./rng";
import type { EnemySpec, StageSpec } from "./stages";
import type { CombatStats } from "./stats";
import { damageReduction } from "./stats";
import type { SkillMods } from "./talents";

export const TICKS_PER_SECOND = 10;
export const MAX_TICKS = 180 * TICKS_PER_SECOND;
export const POTIONS_PER_FIGHT = 3;
const POTION_HEAL = 0.35;
const POTION_CD = 30;

/** Skills, potion, or a movement change: `m:dx,dy` with dx, dy ∈ {-1, 0, 1} (held until the next `m:`). */
export type MoveAction = `m:${number},${number}`;
export type Action = "s0" | "s1" | "s2" | "s3" | "potion" | MoveAction;
const MOVE_RE = /^m:(-1|0|1),(-1|0|1)$/;

/** Arena in logical units (the renderer maps 1 unit = 1 px at scale 1). */
export const ARENA = { w: 360, h: 280, heroSpeed: 3.2 };
export interface Aoe { x: number; y: number; r: number }
export type InputLog = [number, Action][];
export type DamageKind = "physical" | "magic";

export interface HeroProfile {
  name: string;
  cls: ClassId;
  level: number;
  stats: CombatStats;
  mods: SkillMods[];
  ultimate: boolean;
  uniqueEffects: string[];
}

export interface SkillDef {
  name: string;
  cd: number; // seconds
  mana: number;
  kind: DamageKind;
  icon: string;
  /** defensive skill that counters the Lag Wyrm's breath */
  counter?: "interrupt" | "dodge" | "reduce" | "taunt";
}

export const SKILLS: Record<ClassId, [SkillDef, SkillDef, SkillDef, SkillDef]> = {
  wizard: [
    { name: "Fireball", cd: 5, mana: 18, kind: "magic", icon: "🔥" },
    { name: "Frost Nova", cd: 12, mana: 22, kind: "magic", icon: "❄", counter: "interrupt" },
    { name: "Arcane Barrage", cd: 8, mana: 20, kind: "magic", icon: "✨" },
    { name: "Meteor", cd: 30, mana: 40, kind: "magic", icon: "☄" },
  ],
  rogue: [
    { name: "Backstab", cd: 6, mana: 12, kind: "physical", icon: "🗡" },
    { name: "Poison Blade", cd: 10, mana: 15, kind: "physical", icon: "🧪" },
    { name: "Smoke Bomb", cd: 14, mana: 15, kind: "physical", icon: "💨", counter: "dodge" },
    { name: "Death Mark", cd: 30, mana: 35, kind: "physical", icon: "☠" },
  ],
  warrior: [
    { name: "Cleave", cd: 6, mana: 10, kind: "physical", icon: "🪓" },
    { name: "Shield Wall", cd: 14, mana: 12, kind: "physical", icon: "🛡", counter: "reduce" },
    { name: "Battle Cry", cd: 18, mana: 15, kind: "physical", icon: "📯" },
    { name: "Bladestorm", cd: 30, mana: 30, kind: "physical", icon: "🌀" },
  ],
  shaman: [
    { name: "Chain Lightning", cd: 6, mana: 18, kind: "magic", icon: "⚡" },
    { name: "Healing Totem", cd: 15, mana: 25, kind: "magic", icon: "🌿" },
    { name: "Earthbind", cd: 12, mana: 15, kind: "magic", icon: "🪨", counter: "interrupt" },
    { name: "Thunderstorm", cd: 30, mana: 40, kind: "magic", icon: "⛈" },
  ],
  hunter: [
    { name: "Aimed Shot", cd: 7, mana: 15, kind: "physical", icon: "🎯" },
    { name: "Multi-Shot", cd: 8, mana: 18, kind: "physical", icon: "🏹" },
    { name: "Call Pet", cd: 14, mana: 15, kind: "physical", icon: "🐺", counter: "taunt" },
    { name: "Stampede", cd: 30, mana: 35, kind: "physical", icon: "🐾" },
  ],
};

export type BattleEvent =
  | { t: "dmg"; target: string; amount: number; crit: boolean; source: string; dot?: boolean }
  | { t: "heal"; target: "hero"; amount: number }
  | { t: "shield"; amount: number }
  | { t: "cast"; skill: number; name: string }
  | { t: "attack"; source: string }
  | { t: "dodge"; target: string }
  | { t: "death"; target: string }
  | { t: "telegraph"; source: string; kind: "breath" | "root" | "slam"; ticks: number; aoe: Aoe }
  | { t: "interrupt"; source: string }
  | { t: "stunned"; target: string; ticks: number }
  | { t: "banner"; text: string }
  | { t: "revive"; target: string }
  | { t: "weakness"; kind: DamageKind }
  | { t: "potion"; amount: number }
  | { t: "end"; result: "win" | "loss" };

interface EnemyState {
  key: string;
  spec: EnemySpec;
  hp: number;
  maxHp: number;
  nextAttack: number;
  slowUntil: number;
  stunUntil: number;
  poisonUntil: number;
  poisonDps: number;
  enraged: boolean;
  revived: boolean;
  reviveAt: number;
  windupUntil: number;
  windupKind: "breath" | "root" | "slam" | null;
  aoe: Aoe | null;
  nextSlam: number;
  x: number;
  y: number;
  nextMechanic: number;
  alive: boolean;
}

export interface HeroState {
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  shield: number;
  cooldowns: number[]; // tick when ready
  potions: number;
  potionReadyAt: number;
  nextAuto: number;
  stunUntil: number;
  buffs: { shieldWall: number; smoke: number; battleCry: number; totem: number; deathMark: number; petFrenzy: number; bladestorm: number };
  spells: number;
  secondWindUsed: boolean;
  nextPet: number;
  x: number;
  y: number;
  move: [number, number];
}

export class Battle {
  readonly rng: Rng;
  tick = 0;
  hero: HeroState;
  enemies: EnemyState[];
  weakness: DamageKind | null = null;
  result: "win" | "loss" | null = null;
  readonly skills: SkillDef[];
  private readonly autoInterval: number;
  private readonly hasPet: boolean;

  constructor(readonly seed: number, readonly stage: StageSpec, readonly profile: HeroProfile) {
    this.rng = createRng(seed);
    const s = profile.stats;
    this.skills = SKILLS[profile.cls];
    this.autoInterval = Math.max(5, Math.round(14 / (1 + s.hastePct)));
    this.hasPet = profile.cls === "hunter";
    this.hero = {
      hp: s.hp,
      maxHp: s.hp,
      mp: s.mp,
      maxMp: s.mp,
      shield: 0,
      cooldowns: [0, 0, 0, 0],
      potions: POTIONS_PER_FIGHT,
      potionReadyAt: 0,
      nextAuto: 8,
      stunUntil: 0,
      buffs: { shieldWall: 0, smoke: 0, battleCry: 0, totem: 0, deathMark: 0, petFrenzy: 0, bladestorm: 0 },
      spells: 0,
      secondWindUsed: false,
      nextPet: 12,
      x: 110,
      y: 190,
      move: [0, 0],
    };
    this.enemies = stage.enemies.map((e, i) => ({
      key: e.key,
      spec: e,
      hp: e.hp,
      maxHp: e.hp,
      nextAttack: 15 + i * 5,
      slowUntil: 0,
      stunUntil: 0,
      poisonUntil: 0,
      poisonDps: 0,
      enraged: false,
      revived: false,
      reviveAt: 0,
      windupUntil: 0,
      windupKind: null,
      aoe: null,
      nextSlam: e.isBoss ? 60 : Infinity,
      x: e.isBoss ? 255 : 230 + (i % 2) * 40,
      y: e.isBoss ? 120 : 110 + i * 45,
      nextMechanic: e.mechanic === "breath" ? 100 : e.mechanic === "root" ? 80 : e.mechanic === "weakness" ? 0 : Infinity,
      alive: true,
    }));
  }

  get over() {
    return this.result !== null;
  }

  private has(effect: string) {
    return this.profile.uniqueEffects.includes(effect);
  }

  /** Is the action usable right now? (Invalid actions are ignored — deterministic on replay too.) */
  canUse(action: Action): boolean {
    const h = this.hero;
    if (this.over) return false;
    if (action.startsWith("m:")) return MOVE_RE.test(action);
    if (this.tick < h.stunUntil) return false;
    if (action === "potion") return h.potions > 0 && this.tick >= h.potionReadyAt && h.hp < h.maxHp;
    const i = Number(action[1]);
    if (i === 3 && !this.profile.ultimate) return false;
    return this.tick >= h.cooldowns[i] && h.mp >= this.manaCost(i);
  }

  manaCost(i: number) {
    return Math.round(this.skills[i].mana * (1 - this.profile.mods[i].manaPct));
  }

  cooldownTicks(i: number) {
    return Math.round((this.skills[i].cd * TICKS_PER_SECOND * (1 - this.profile.mods[i].cdPct)) / (1 + this.profile.stats.hastePct));
  }

  heroInside(aoe: Aoe | null): boolean {
    return !!aoe && Math.hypot(this.hero.x - aoe.x, this.hero.y - aoe.y) <= aoe.r;
  }

  private target(): EnemyState | undefined {
    return this.enemies.find((e) => e.alive && e.hp > 0);
  }
  private alive() {
    return this.enemies.filter((e) => e.alive && e.hp > 0);
  }

  /** Damage from the hero (or pet) to an enemy. */
  private hit(e: EnemyState, mult: number, kind: DamageKind, source: string, out: BattleEvent[], opts: { critBonus?: number; forceCrit?: boolean; ignoreArmor?: boolean; dot?: boolean } = {}) {
    if (!e.alive || e.hp <= 0) return 0;
    const s = this.profile.stats;
    let dmg = s.attack * mult * (0.9 + this.rng() * 0.2);
    let crit = opts.forceCrit || this.tick < this.hero.buffs.deathMark || this.rng() < s.critChance + (opts.critBonus ?? 0);
    if (opts.dot) crit = false;
    if (crit) dmg *= s.critMult;
    if (this.tick < this.hero.buffs.battleCry) dmg *= 1.4;
    if (this.profile.cls === "rogue" && (this.tick < e.slowUntil || this.tick < e.poisonUntil)) dmg *= 1.2; // Opportunist
    if (this.weakness) dmg *= kind === this.weakness ? 1.5 : 0.6;
    if (!opts.ignoreArmor) dmg *= 1 - damageReduction(e.spec.armor, this.profile.level);
    const amount = Math.max(1, Math.round(dmg));
    e.hp -= amount;
    out.push({ t: "dmg", target: e.key, amount, crit, source, dot: opts.dot });
    if (e.hp <= 0) this.kill(e, out);
    return amount;
  }

  private kill(e: EnemyState, out: BattleEvent[]) {
    if (e.spec.mechanic === "revive" && !e.revived) {
      e.hp = 0;
      e.revived = true;
      e.reviveAt = this.tick + 20;
      e.windupKind = null;
      out.push({ t: "death", target: e.key });
      out.push({ t: "banner", text: `${e.spec.def.name} is rising again…` });
      return;
    }
    e.alive = false;
    e.hp = 0;
    out.push({ t: "death", target: e.key });
  }

  private heal(amount: number, out: BattleEvent[]) {
    const h = this.hero;
    const real = Math.max(0, Math.min(h.maxHp - h.hp, Math.round(amount)));
    h.hp += real;
    if (real > 0) out.push({ t: "heal", target: "hero", amount: real });
    if (this.profile.cls === "shaman" && amount > 0) {
      const sh = Math.round(amount * 0.3 * (1 + this.profile.mods[1].effectPct));
      h.shield = Math.min(h.maxHp * 0.5, h.shield + sh); // Ancestral Guard
      out.push({ t: "shield", amount: sh });
    }
  }

  /** Damage from an enemy to the hero. */
  private hurtHero(e: EnemyState, mult: number, out: BattleEvent[], source = e.key) {
    const h = this.hero;
    if (this.tick < h.buffs.smoke && this.rng() < 0.8) {
      out.push({ t: "dodge", target: "hero" });
      return;
    }
    let dmg = e.spec.attack * mult * (0.9 + this.rng() * 0.2) * (e.enraged ? 1.6 : 1);
    dmg *= 1 - damageReduction(this.profile.stats.armor, e.spec.level);
    if (this.tick < h.buffs.shieldWall) {
      dmg *= 0.4;
      if (this.has("Shield Wall reflects damage")) this.hit(e, 0.5, "physical", "reflect", out);
    }
    let amount = Math.max(1, Math.round(dmg));
    if (h.shield > 0) {
      const absorbed = Math.min(h.shield, amount);
      h.shield -= absorbed;
      amount -= absorbed;
    }
    h.hp -= amount;
    out.push({ t: "dmg", target: "hero", amount, crit: false, source });
    if (this.profile.cls === "warrior" && !h.secondWindUsed && h.hp > 0 && h.hp < h.maxHp * 0.3) {
      h.secondWindUsed = true;
      this.heal(h.maxHp * 0.25, out);
      out.push({ t: "banner", text: "Second Wind!" });
    }
  }

  private cast(i: number, out: BattleEvent[]) {
    const h = this.hero;
    const sk = this.skills[i];
    const m = this.profile.mods[i];
    h.mp -= this.manaCost(i);
    h.cooldowns[i] = this.tick + this.cooldownTicks(i);
    out.push({ t: "cast", skill: i, name: sk.name });
    const dmg = 1 + m.dmgPct;
    const eff = 1 + m.effectPct;
    const tgt = this.target();
    let forceCrit = false;
    if (this.profile.cls === "wizard") {
      h.spells++;
      if (h.spells % 4 === 0) forceCrit = true; // Mana Surge
    }
    const counterWindup = (kind: "interrupt") => {
      if (kind !== "interrupt") return;
      for (const e of this.alive()) if (e.windupKind && e.windupKind !== "slam" && this.tick < e.windupUntil) {
        e.windupKind = null;
        e.aoe = null;
        out.push({ t: "interrupt", source: e.key });
      }
    };
    switch (`${this.profile.cls}:${i}`) {
      case "wizard:0": {
        if (tgt) this.hit(tgt, 2.6 * dmg, "magic", sk.name, out, { forceCrit });
        if (this.has("Fireball chains to 1 extra target")) { const other = this.alive().find((e) => e !== tgt); if (other) this.hit(other, 1.6 * dmg, "magic", sk.name, out); }
        break;
      }
      case "wizard:1":
        for (const e of this.alive()) {
          this.hit(e, (this.has("Frost Nova also deals heavy damage") ? 2.5 : 1) * dmg, "magic", sk.name, out, { forceCrit });
          e.slowUntil = this.tick + Math.round(40 * eff);
        }
        counterWindup("interrupt");
        break;
      case "wizard:2": {
        const bolts = this.has("Arcane Barrage fires 2 extra bolts") ? 7 : 5;
        for (let b = 0; b < bolts; b++) { const t = this.target(); if (t) this.hit(t, 0.6 * dmg * eff, "magic", sk.name, out, { forceCrit: forceCrit && b === 0 }); }
        break;
      }
      case "wizard:3":
        for (const e of this.alive()) this.hit(e, 6 * dmg, "magic", sk.name, out, { forceCrit });
        break;
      case "rogue:0":
        if (tgt) this.hit(tgt, 2.4 * dmg, "physical", sk.name, out, { critBonus: 0.5, forceCrit: this.has("Backstab always crits") });
        break;
      case "rogue:1":
        if (tgt) {
          tgt.poisonUntil = this.tick + 80;
          tgt.poisonDps = 0.35 * dmg * eff * (this.has("Poison stacks twice as fast") ? 2 : 1);
          this.hit(tgt, 0.8 * dmg, "physical", sk.name, out);
        }
        break;
      case "rogue:2":
        h.buffs.smoke = this.tick + Math.round(40 * eff * (this.has("Smoke Bomb lasts twice as long") ? 2 : 1));
        out.push({ t: "banner", text: "Vanished in smoke!" });
        break;
      case "rogue:3":
        h.buffs.deathMark = this.tick + Math.round(50 * eff);
        break;
      case "warrior:0": {
        const times = this.has("Cleave hits twice") ? 2 : 1;
        for (let k = 0; k < times; k++) for (const e of this.alive()) this.hit(e, 1.6 * dmg, "physical", sk.name, out);
        break;
      }
      case "warrior:1":
        h.buffs.shieldWall = this.tick + Math.round(50 * eff);
        break;
      case "warrior:2":
        h.buffs.battleCry = this.tick + Math.round(80 * eff);
        if (this.has("Battle Cry heals 15% HP")) this.heal(h.maxHp * 0.15, out);
        break;
      case "warrior:3":
        h.buffs.bladestorm = this.tick + 30;
        break;
      case "shaman:0": {
        let jumps = 2 + (this.has("Chain Lightning jumps 2 extra times") ? 2 : 0);
        let mult = 1.8 * dmg;
        const order = this.alive();
        let idx = 0;
        while (order.length && jumps-- >= 0) {
          this.hit(order[idx % order.length], mult, "magic", sk.name, out);
          mult *= 0.7;
          idx++;
          if (!order.some((e) => e.alive)) break;
        }
        break;
      }
      case "shaman:1":
        h.buffs.totem = this.tick + 80;
        break;
      case "shaman:2":
        for (const e of this.alive()) {
          e.slowUntil = this.tick + Math.round(40 * eff);
          if (this.has("Earthbind also stuns")) { e.stunUntil = this.tick + 20; out.push({ t: "stunned", target: e.key, ticks: 20 }); }
          this.hit(e, 0.6 * dmg, "magic", sk.name, out);
        }
        counterWindup("interrupt");
        break;
      case "shaman:3": {
        let total = 0;
        for (const e of this.alive()) total += this.hit(e, 4 * dmg, "magic", sk.name, out);
        this.heal(total * 0.3 * eff, out);
        break;
      }
      case "hunter:0":
        if (tgt) this.hit(tgt, 3 * dmg, "physical", sk.name, out, { ignoreArmor: this.has("Aimed Shot ignores armor") });
        break;
      case "hunter:1": {
        const times = this.has("Multi-Shot fires twice") ? 2 : 1;
        for (let k = 0; k < times; k++) for (const e of this.alive()) this.hit(e, 1.3 * dmg, "physical", sk.name, out);
        break;
      }
      case "hunter:2":
        h.buffs.petFrenzy = this.tick + Math.round(50 * eff);
        break;
      case "hunter:3":
        for (const e of this.alive()) this.hit(e, 5 * dmg, "physical", sk.name, out);
        break;
    }
  }

  /** Advance one tick, applying any actions the player pressed this tick. */
  step(actions: Action[] = []): BattleEvent[] {
    const out: BattleEvent[] = [];
    if (this.over) return out;
    const h = this.hero;
    const t = this.tick;

    // player actions
    for (const a of actions) {
      if (!this.canUse(a)) continue;
      if (a.startsWith("m:")) {
        const [dx, dy] = a.slice(2).split(",").map(Number);
        h.move = [dx, dy];
        continue;
      }
      if (a === "potion") {
        h.potions--;
        h.potionReadyAt = t + POTION_CD;
        const before = h.hp;
        this.heal(h.maxHp * POTION_HEAL, out);
        out.push({ t: "potion", amount: h.hp - before });
      } else this.cast(Number(a[1]), out);
      if (this.alive().length === 0 && !this.enemies.some((e) => e.reviveAt > t)) break;
    }

    // movement (rooted/stunned heroes can't move)
    if ((h.move[0] || h.move[1]) && t >= h.stunUntil) {
      const len = Math.hypot(h.move[0], h.move[1]);
      h.x = Math.min(ARENA.w - 16, Math.max(16, h.x + (h.move[0] / len) * ARENA.heroSpeed));
      h.y = Math.min(ARENA.h - 12, Math.max(60, h.y + (h.move[1] / len) * ARENA.heroSpeed));
    }

    // regen
    h.mp = Math.min(h.maxMp, h.mp + h.maxMp * 0.0035 + 0.3);
    if (t < h.buffs.totem && t % 10 === 0) this.heal(h.maxHp * 0.04 * (this.has("Healing Totem heals twice as fast") ? 2 : 1) * (1 + this.profile.mods[1].effectPct), out);

    // weakness rotation (Patch Note Lich)
    for (const e of this.alive()) if (e.spec.mechanic === "weakness" && t >= e.nextMechanic) {
      this.weakness = this.weakness === "physical" ? "magic" : "physical";
      e.nextMechanic = t + 150;
      out.push({ t: "weakness", kind: this.weakness });
    }

    // hero auto-attacks
    if (t >= h.nextAuto && t >= h.stunUntil) {
      const tgt = this.target();
      if (tgt) {
        const kind: DamageKind = this.profile.cls === "wizard" || this.profile.cls === "shaman" ? "magic" : "physical";
        out.push({ t: "attack", source: "hero" });
        this.hit(tgt, 1, kind, "auto", out);
      }
      h.nextAuto = t + this.autoInterval;
    }
    if (t < h.buffs.bladestorm && t % 5 === 0) for (const e of this.alive()) this.hit(e, 0.9 * (1 + this.profile.mods[3].dmgPct), "physical", "Bladestorm", out);

    // pet
    if (this.hasPet && t >= h.nextPet) {
      const tgt = this.target();
      const frenzy = t < h.buffs.petFrenzy;
      const packBond = 1 + this.profile.level * 0.02;
      const times = this.has("Pet attacks twice") ? 2 : 1;
      if (tgt) for (let k = 0; k < times; k++) this.hit(tgt, 0.35 * packBond * (frenzy ? 1.3 * (1 + this.profile.mods[2].effectPct) : 1), "physical", "pet", out);
      h.nextPet = t + (frenzy ? 4 : 12);
    }

    // DoTs
    if (t % 10 === 0) for (const e of this.alive()) if (t < e.poisonUntil) this.hit(e, e.poisonDps, "physical", "Poison", out, { dot: true });

    // enemies
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (e.reviveAt && t >= e.reviveAt && e.hp <= 0) {
        e.hp = Math.round(e.maxHp * 0.5);
        e.reviveAt = 0;
        e.enraged = true;
        out.push({ t: "revive", target: e.key });
        continue;
      }
      if (e.hp <= 0) continue;
      if (e.spec.mechanic === "enrage" && !e.enraged && e.hp <= e.maxHp / 2) {
        e.enraged = true;
        out.push({ t: "banner", text: `${e.spec.def.name} is ENRAGED!` });
      }
      if (t < e.stunUntil) continue;
      // telegraphed mechanics: a ground circle at the hero's position — move out or counter it
      const special = e.spec.mechanic === "breath" || e.spec.mechanic === "root" ? e.spec.mechanic : null;
      if (!e.windupKind && special && t >= e.nextMechanic) {
        e.windupKind = special;
        e.aoe = { x: Math.round(h.x), y: Math.round(h.y), r: special === "breath" ? 58 : 44 };
        e.windupUntil = t + (special === "breath" ? 30 : 15);
        e.nextMechanic = t + (special === "breath" ? 120 : 100);
        out.push({ t: "telegraph", source: e.key, kind: special, ticks: e.windupUntil - t, aoe: e.aoe });
      } else if (!e.windupKind && t >= e.nextSlam) {
        e.windupKind = "slam";
        e.aoe = { x: Math.round(h.x), y: Math.round(h.y), r: 40 };
        e.windupUntil = t + 16;
        e.nextSlam = t + 85;
        out.push({ t: "telegraph", source: e.key, kind: "slam", ticks: 16, aoe: e.aoe });
      }
      if (e.windupKind && t >= e.windupUntil) {
        const kind = e.windupKind;
        const inside = this.heroInside(e.aoe);
        e.windupKind = null;
        e.aoe = null;
        if (!inside) out.push({ t: "dodge", target: "hero" });
        else if (kind === "breath") {
          if (t < h.buffs.petFrenzy) out.push({ t: "banner", text: "Your pet takes the breath!" });
          else this.hurtHero(e, 3.5, out, `${e.key}:breath`);
        } else if (kind === "slam") this.hurtHero(e, 2.2, out, `${e.key}:slam`);
        else {
          h.stunUntil = t + 15;
          out.push({ t: "stunned", target: "hero", ticks: 15 });
        }
        continue;
      }
      if (e.windupKind) continue;
      if (t >= e.nextAttack) {
        out.push({ t: "attack", source: e.key });
        this.hurtHero(e, 1, out);
        const interval = e.spec.def.interval * (t < e.slowUntil ? 1.6 : 1) * (e.enraged ? 0.8 : 1);
        e.nextAttack = t + Math.round(interval);
      }
    }

    this.tick++;
    const pendingRevive = this.enemies.some((e) => e.alive && e.hp <= 0 && e.reviveAt);
    if (!pendingRevive && this.enemies.every((e) => !e.alive)) this.result = "win";
    else if (h.hp <= 0) this.result = "loss";
    else if (this.tick >= MAX_TICKS) this.result = "loss";
    if (this.result) out.push({ t: "end", result: this.result });
    return out;
  }
}

/** Run a whole fight from an input log (server-side verification and tests). */
export function replay(seed: number, stage: StageSpec, profile: HeroProfile, inputs: InputLog): { result: "win" | "loss"; ticks: number; hpLeft: number } {
  const b = new Battle(seed, stage, profile);
  const byTick = new Map<number, Action[]>();
  for (const [tick, a] of inputs) {
    if (!byTick.has(tick)) byTick.set(tick, []);
    byTick.get(tick)!.push(a);
  }
  while (!b.over) b.step(byTick.get(b.tick) ?? []);
  return { result: b.result!, ticks: b.tick, hpLeft: b.hero.hp };
}

/** A simple "good player" policy used by the balance sim and tests: casts on cooldown, potions when low, counters telegraphs. */
export function autoPlay(seed: number, stage: StageSpec, profile: HeroProfile): { result: "win" | "loss"; ticks: number; inputs: InputLog } {
  const b = new Battle(seed, stage, profile);
  const inputs: InputLog = [];
  const counterIdx = b.skills.findIndex((s) => s.counter);
  while (!b.over) {
    const acts: Action[] = [];
    const danger = b.enemies.find((e) => e.alive && e.aoe && b.heroInside(e.aoe));
    const want: [number, number] = danger?.aoe
      ? [Math.sign(b.hero.x - danger.aoe.x) || -1, Math.sign(b.hero.y - danger.aoe.y) || 1]
      : [Math.sign(110 - b.hero.x) * (Math.abs(110 - b.hero.x) > 4 ? 1 : 0), Math.sign(190 - b.hero.y) * (Math.abs(190 - b.hero.y) > 4 ? 1 : 0)];
    if (want[0] !== b.hero.move[0] || want[1] !== b.hero.move[1]) acts.push(`m:${want[0]},${want[1]}`);
    const winding = b.enemies.some((e) => e.alive && e.windupKind === "breath");
    if (winding && counterIdx >= 0 && b.canUse(`s${counterIdx}` as Action)) acts.push(`s${counterIdx}` as Action);
    else {
      if (b.hero.hp < b.hero.maxHp * 0.4 && b.canUse("potion")) acts.push("potion");
      for (const i of [3, 0, 2, 1]) {
        if (i === counterIdx && b.enemies.some((e) => e.spec.mechanic === "breath")) continue; // save the counter
        if (b.canUse(`s${i}` as Action)) {
          acts.push(`s${i}` as Action);
          break;
        }
      }
    }
    for (const a of acts) inputs.push([b.tick, a]);
    b.step(acts);
  }
  return { result: b.result!, ticks: b.tick, inputs };
}
