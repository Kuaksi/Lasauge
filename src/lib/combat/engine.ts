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
import type { SkillMods } from "./talents";

export const MAX_TURNS = 60;
export const POTIONS_PER_FIGHT = 3;
const POTION_HEAL = 0.35;
const DEFEND_REDUCTION = 0.5;
const DEFEND_VS_CHARGED = 0.25;

export type Action = "attack" | "s0" | "s1" | "s2" | "s3" | "defend" | "potion";
export const ACTIONS: Action[] = ["attack", "s0", "s1", "s2", "s3", "defend", "potion"];
/** The hero's actions in order — that's the whole input log. */
export type InputLog = Action[];
export type DamageKind = "physical" | "magic";

export interface HeroProfile {
  name: string;
  cls: ClassId;
  level: number;
  stats: CombatStats;
  mods: SkillMods[];
  ultimate: boolean;
  uniqueEffects: string[];
  /** active companion pet (any class) */
  pet?: { id: string; name: string; sprite: string; strike: number } | null;
}

export interface SkillDef {
  name: string;
  /** cooldown in turns */
  cd: number;
  mana: number;
  kind: DamageKind;
  icon: string;
  desc: string;
  /** defensive skill that answers a charged boss attack */
  counter?: "interrupt" | "dodge" | "reduce" | "taunt";
}

export const SKILLS: Record<ClassId, [SkillDef, SkillDef, SkillDef, SkillDef]> = {
  wizard: [
    { name: "Fireball", cd: 2, mana: 18, kind: "magic", icon: "🔥", desc: "Heavy fire damage." },
    { name: "Frost Nova", cd: 4, mana: 22, kind: "magic", icon: "❄", desc: "Damage + slow. Interrupts a charging boss.", counter: "interrupt" },
    { name: "Arcane Barrage", cd: 3, mana: 20, kind: "magic", icon: "✨", desc: "Five quick arcane bolts." },
    { name: "Meteor", cd: 7, mana: 40, kind: "magic", icon: "☄", desc: "Massive fire damage." },
  ],
  rogue: [
    { name: "Backstab", cd: 2, mana: 12, kind: "physical", icon: "🗡", desc: "Big hit with +50% crit chance." },
    { name: "Poison Blade", cd: 3, mana: 15, kind: "physical", icon: "🧪", desc: "Poison damage every turn for 4 turns." },
    { name: "Smoke Bomb", cd: 4, mana: 15, kind: "physical", icon: "💨", desc: "Dodge most attacks for 2 turns.", counter: "dodge" },
    { name: "Death Mark", cd: 7, mana: 35, kind: "physical", icon: "☠", desc: "All your hits crit for 2 turns." },
  ],
  warrior: [
    { name: "Cleave", cd: 2, mana: 10, kind: "physical", icon: "🪓", desc: "A heavy cleaving strike." },
    { name: "Shield Wall", cd: 4, mana: 12, kind: "physical", icon: "🛡", desc: "−60% damage taken for 2 turns.", counter: "reduce" },
    { name: "Battle Cry", cd: 5, mana: 15, kind: "physical", icon: "📯", desc: "+40% damage for 3 turns." },
    { name: "Bladestorm", cd: 7, mana: 30, kind: "physical", icon: "🌀", desc: "Spin for 4 hits." },
  ],
  shaman: [
    { name: "Chain Lightning", cd: 2, mana: 18, kind: "magic", icon: "⚡", desc: "Lightning that strikes several times." },
    { name: "Healing Totem", cd: 4, mana: 25, kind: "magic", icon: "🌿", desc: "Heal 10% HP each turn for 4 turns." },
    { name: "Earthbind", cd: 4, mana: 15, kind: "magic", icon: "🪨", desc: "Damage + slow. Interrupts a charging boss.", counter: "interrupt" },
    { name: "Thunderstorm", cd: 7, mana: 40, kind: "magic", icon: "⛈", desc: "Huge damage, heals you for 30% of it." },
  ],
  hunter: [
    { name: "Aimed Shot", cd: 2, mana: 15, kind: "physical", icon: "🎯", desc: "A precise, powerful shot." },
    { name: "Multi-Shot", cd: 3, mana: 18, kind: "physical", icon: "🏹", desc: "A volley of arrows." },
    { name: "Call Pet", cd: 4, mana: 15, kind: "physical", icon: "🐺", desc: "Pet frenzy for 2 turns; it takes charged breath attacks.", counter: "taunt" },
    { name: "Stampede", cd: 7, mana: 35, kind: "physical", icon: "🐾", desc: "Your pack tramples the boss." },
  ],
};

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
  buffs: { shieldWall: number; smoke: number; battleCry: number; totem: number; deathMark: number; petFrenzy: number };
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
  readonly skills: SkillDef[];
  private readonly hasPet: boolean;

  constructor(readonly seed: number, readonly stage: StageSpec, readonly profile: HeroProfile) {
    this.rng = createRng(seed);
    const s = profile.stats;
    this.skills = SKILLS[profile.cls];
    this.hasPet = profile.cls === "hunter" || !!profile.pet;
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
      buffs: { shieldWall: 0, smoke: 0, battleCry: 0, totem: 0, deathMark: 0, petFrenzy: 0 },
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
    return Math.round(this.skills[i].mana * (1 - this.profile.mods[i].manaPct));
  }

  cooldownTurns(i: number) {
    return Math.max(1, Math.round((this.skills[i].cd * (1 - this.profile.mods[i].cdPct)) / (1 + this.profile.stats.hastePct * 0.5)));
  }

  canUse(a: Action): boolean {
    if (this.over) return false;
    if (a === "attack" || a === "defend") return true;
    if (a === "potion") return this.hero.potions > 0 && this.hero.hp < this.hero.maxHp;
    const i = Number(a[1]);
    if (i === 3 && !this.profile.ultimate) return false;
    return this.hero.cooldowns[i] === 0 && this.hero.mp >= this.manaCost(i);
  }

  // ───────────── damage helpers ─────────────

  private hit(mult: number, kind: DamageKind, source: string, out: BattleEvent[], opts: { critBonus?: number; forceCrit?: boolean; ignoreArmor?: boolean; dot?: boolean } = {}) {
    const b = this.boss;
    if (b.hp <= 0) return 0;
    const s = this.profile.stats;
    let dmg = s.attack * mult * (0.9 + this.rng() * 0.2);
    let crit = !!opts.forceCrit || this.hero.buffs.deathMark > 0 || this.rng() < s.critChance + (opts.critBonus ?? 0);
    if (!opts.dot && !this.hero.firstHitDone) {
      this.hero.firstHitDone = true;
      if (this.has("Your first attack each fight always crits")) crit = true;
    }
    if (opts.dot) crit = false;
    if (crit) dmg *= s.critMult;
    if (this.hero.buffs.battleCry > 0) dmg *= 1.4;
    if (this.profile.cls === "rogue" && (b.slowTurns > 0 || b.poisonTurns > 0)) dmg *= 1.2; // Opportunist
    if (this.weakness) dmg *= kind === this.weakness ? 1.5 : 0.6;
    if (!opts.ignoreArmor) dmg *= 1 - damageReduction(b.spec.armor, this.profile.level);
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
      const sh = Math.round(amount * 0.3 * (1 + this.profile.mods[1].effectPct));
      h.shield = Math.min(h.maxHp * 0.5, h.shield + sh); // Ancestral Guard
      out.push({ t: "shield", amount: sh });
    }
  }

  private hurtHero(mult: number, out: BattleEvent[], source: string, charged = false) {
    const h = this.hero;
    const b = this.boss;
    if (h.buffs.smoke > 0 && this.rng() < 0.8) return void out.push({ t: "dodge", target: "hero" });
    let dmg = b.spec.attack * mult * (0.9 + this.rng() * 0.2) * (b.enraged ? 1.5 : 1) * (b.slowTurns > 0 ? 0.7 : 1);
    dmg *= 1 - damageReduction(this.profile.stats.armor, b.spec.level);
    if (h.defending) dmg *= charged ? DEFEND_VS_CHARGED : DEFEND_REDUCTION;
    if (charged && this.has("Take 30% less damage from charged attacks")) dmg *= 0.7;
    if (h.buffs.shieldWall > 0) {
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

  private cast(i: number, out: BattleEvent[]) {
    const h = this.hero;
    const b = this.boss;
    const sk = this.skills[i];
    const m = this.profile.mods[i];
    h.mp -= this.manaCost(i);
    h.cooldowns[i] = this.cooldownTurns(i) + 1; // +1 because the end of this round ticks once
    out.push({ t: "action", action: `s${i}` as Action, name: sk.name });
    const dmg = 1 + m.dmgPct;
    const eff = 1 + m.effectPct;
    let forceCrit = false;
    if (this.profile.cls === "wizard") {
      h.spells++;
      if (h.spells % 4 === 0) forceCrit = true; // Mana Surge
    }
    const interrupt = () => {
      if (b.charging && b.charging !== "slam") {
        b.charging = null;
        out.push({ t: "interrupt" });
      }
    };
    switch (`${this.profile.cls}:${i}`) {
      case "wizard:0":
        this.hit(2.6 * dmg, "magic", sk.name, out, { forceCrit });
        if (this.has("Fireball chains to 1 extra target")) this.hit(1.2 * dmg, "magic", sk.name, out);
        break;
      case "wizard:1":
        this.hit((this.has("Frost Nova also deals heavy damage") ? 2.5 : 1.2) * dmg, "magic", sk.name, out, { forceCrit });
        b.slowTurns = Math.round(2 * eff);
        interrupt();
        break;
      case "wizard:2":
        for (let k = 0; k < (this.has("Arcane Barrage fires 2 extra bolts") ? 7 : 5); k++) this.hit(0.62 * dmg * eff, "magic", sk.name, out, { forceCrit: forceCrit && k === 0 });
        break;
      case "wizard:3":
        this.hit(6 * dmg, "magic", sk.name, out, { forceCrit });
        break;
      case "rogue:0":
        this.hit(2.4 * dmg, "physical", sk.name, out, { critBonus: 0.5, forceCrit: this.has("Backstab always crits") });
        break;
      case "rogue:1":
        b.poisonTurns = 4;
        b.poisonDmg = 0.7 * dmg * eff * (this.has("Poison stacks twice as fast") ? 2 : 1);
        this.hit(0.9 * dmg, "physical", sk.name, out);
        break;
      case "rogue:2":
        h.buffs.smoke = Math.round(2 * eff) * (this.has("Smoke Bomb lasts twice as long") ? 2 : 1) + 1;
        out.push({ t: "banner", text: "Vanished in smoke!" });
        break;
      case "rogue:3":
        h.buffs.deathMark = Math.round(2 * eff) + 1;
        break;
      case "warrior:0":
        for (let k = 0; k < (this.has("Cleave hits twice") ? 2 : 1); k++) this.hit(2.1 * dmg, "physical", sk.name, out);
        break;
      case "warrior:1":
        h.buffs.shieldWall = Math.round(2 * eff) + 1;
        break;
      case "warrior:2":
        h.buffs.battleCry = Math.round(3 * eff) + 1;
        if (this.has("Battle Cry heals 15% HP")) this.heal(h.maxHp * 0.15, out);
        break;
      case "warrior:3":
        for (let k = 0; k < 4; k++) this.hit(1.3 * dmg, "physical", sk.name, out);
        break;
      case "shaman:0": {
        let mult = 1.8 * dmg;
        for (let k = 0; k < 3 + (this.has("Chain Lightning jumps 2 extra times") ? 2 : 0); k++) {
          this.hit(mult, "magic", sk.name, out);
          mult *= 0.6;
        }
        break;
      }
      case "shaman:1":
        h.buffs.totem = 5;
        break;
      case "shaman:2":
        b.slowTurns = Math.round(2 * eff);
        if (this.has("Earthbind also stuns")) {
          b.stunTurns = 1;
          out.push({ t: "stunned", target: "boss" });
        }
        this.hit(0.8 * dmg, "magic", sk.name, out);
        interrupt();
        break;
      case "shaman:3":
        this.heal(this.hit(4.2 * dmg, "magic", sk.name, out) * 0.3 * eff, out);
        break;
      case "hunter:0":
        this.hit(3 * dmg, "physical", sk.name, out, { ignoreArmor: this.has("Aimed Shot ignores armor") });
        break;
      case "hunter:1":
        for (let k = 0; k < (this.has("Multi-Shot fires twice") ? 6 : 3); k++) this.hit(0.75 * dmg, "physical", sk.name, out);
        break;
      case "hunter:2":
        h.buffs.petFrenzy = Math.round(2 * eff) + 1;
        break;
      case "hunter:3":
        this.hit(5 * dmg, "physical", sk.name, out);
        break;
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
    } else if (a === "potion") {
      h.potions--;
      out.push({ t: "action", action: "potion", name: "Potion" });
      this.heal(h.maxHp * POTION_HEAL * (this.has("Potions heal twice as much") ? 2 : 1), out);
    } else this.cast(Number(a[1]), out);
  }

  private petTurn(out: BattleEvent[]) {
    if (!this.hasPet || this.boss.hp <= 0) return;
    const hunter = this.profile.cls === "hunter";
    const frenzy = hunter && this.hero.buffs.petFrenzy > 0;
    // Hunters' class pet scales with Pack Bond; other classes' companions hit by pet rarity.
    const base = hunter ? Math.max(0.45, this.profile.pet?.strike ?? 0) * (1 + this.profile.level * 0.02) : (this.profile.pet?.strike ?? 0);
    const hits = (frenzy ? 2 : 1) * (this.has("Pet attacks twice") ? 2 : 1);
    out.push({ t: "attack", source: "pet" });
    for (let k = 0; k < hits; k++) this.hit(base * (frenzy ? 1 + this.profile.mods[2].effectPct : 1), "physical", "pet", out);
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
        if (h.defending || h.buffs.smoke > 0) out.push({ t: "dodge", target: "hero" });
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
    if (h.buffs.totem > 0 && h.hp > 0) this.heal(h.maxHp * 0.1 * (this.has("Healing Totem heals twice as fast") ? 2 : 1) * (1 + this.profile.mods[1].effectPct), out);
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
    } else if (this.turn > MAX_TURNS) this.result = "loss";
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
  const counter = b.skills.findIndex((s) => s.counter);
  if (b.boss.charging) {
    const c = b.skills[counter];
    const works = c && (c.counter !== "interrupt" || b.boss.charging !== "slam") && (c.counter !== "taunt" || b.boss.charging === "breath");
    if (works && b.canUse(`s${counter}` as Action)) return `s${counter}` as Action;
    return "defend";
  }
  if (b.hero.hp < b.hero.maxHp * 0.4 && b.canUse("potion")) return "potion";
  for (const a of ["s3", "s0", "s2", "s1"] as Action[]) {
    if (a === `s${counter}`) continue; // save the counter
    if (b.canUse(a)) return a;
  }
  return "attack";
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
