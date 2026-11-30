/**
 * Hero-vs-hero duel engine (pure, deterministic — the server replays it).
 * Side A is the player (actions from input), side B is the opponent's GHOST: their real hero driven by an AI
 * that heals when low, defends when A's big ability is ready, and uses its best abilities otherwise.
 * Uses the same abilities (src/lib/combat/abilities.ts) and damage formulas as boss fights, with PvP scaling
 * (PVP in src/lib/arena/config.ts): less damage, more HP, so fights last a while and nobody gets one-shot.
 * Events use the boss-fight event shape: target "hero" = side A, "boss" = side B (so the arena can draw it).
 */
import { ABILITIES, type AbilityDef, type AbilityOp, type BuffId } from "./abilities";
import type { Action, BattleEvent, HeroProfile, InputLog } from "./engine";
import { createRng, type Rng } from "./rng";
import { damageReduction } from "./stats";
import { CLASS_TRAITS } from "./traits";
import { PVP, classModAt } from "@/lib/arena/config";

interface Side {
  p: HeroProfile;
  skills: AbilityDef[];
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  shield: number;
  cooldowns: number[];
  buffs: Record<BuffId, number>;
  potions: number;
  defending: boolean;
  stunned: number;
  slowed: number;
  dotTurns: number;
  dotDmg: number;
  spells: number;
  secondWind: boolean;
  revived: boolean;
  firstHit: boolean;
  /** Mortal Wounds (warrior hits): healing taken is reduced while > 0 */
  wounded: number;
}

function makeSide(p: HeroProfile): Side {
  const mod = classModAt(p.cls, p.level);
  const hp = Math.round(p.stats.hp * PVP.hpMult * mod.hp);
  return {
    p,
    skills: p.abilities.map((id) => ABILITIES[id]).filter(Boolean),
    hp,
    maxHp: hp,
    mp: p.stats.mp,
    maxMp: p.stats.mp,
    shield: 0,
    cooldowns: [0, 0, 0, 0],
    buffs: { guard: 0, dodge: 0, damageUp: 0, allCrit: 0, petFrenzy: 0, regen: 0 },
    potions: PVP.potions,
    defending: false,
    stunned: 0,
    slowed: 0,
    dotTurns: 0,
    dotDmg: 0,
    spells: 0,
    secondWind: false,
    revived: false,
    firstHit: false,
    wounded: 0,
  };
}

export class PvpBattle {
  readonly rng: Rng;
  turn = 1;
  a: Side;
  b: Side;
  result: "win" | "loss" | null = null;

  constructor(readonly seed: number, a: HeroProfile, b: HeroProfile) {
    this.rng = createRng(seed);
    this.a = makeSide(a);
    this.b = makeSide(b);
  }

  get over() {
    return this.result !== null;
  }

  private who(s: Side): "hero" | "boss" {
    return s === this.a ? "hero" : "boss";
  }
  private other(s: Side) {
    return s === this.a ? this.b : this.a;
  }
  private has(s: Side, effect: string) {
    return s.p.uniqueEffects.includes(effect);
  }

  cooldownTurns(s: Side, i: number) {
    return Math.max(1, Math.round(s.skills[i].cd / (1 + s.p.stats.hastePct * 0.5)));
  }

  canUse(s: Side, a: Action): boolean {
    if (this.over) return false;
    if (a === "attack" || a === "defend") return true;
    if (a === "potion") return s.potions > 0 && s.hp < s.maxHp;
    const i = Number(a[1]);
    const sk = s.skills[i];
    return !!sk && s.cooldowns[i] === 0 && s.mp >= sk.mana;
  }

  // ───────────── damage ─────────────

  private hit(att: Side, mult: number, kind: AbilityDef["kind"], source: string, out: BattleEvent[], o: { critBonus?: number; forceCrit?: boolean; ignoreArmor?: boolean; dot?: boolean } = {}) {
    const def = this.other(att);
    if (def.hp <= 0) return 0;
    if (!o.dot && ((def.buffs.dodge > 0 && this.rng() < 0.8) || (CLASS_TRAITS[def.p.cls].dodge > 0 && this.rng() < CLASS_TRAITS[def.p.cls].dodge))) {
      out.push(def === this.a ? { t: "dodge", target: "hero" } : { t: "banner", text: `${def.p.name} dodged!` });
      return 0;
    }
    const s = att.p.stats;
    const mod = classModAt(att.p.cls, att.p.level);
    let dmg = s.attack * mult * (1 - PVP.variance + this.rng() * 2 * PVP.variance) * PVP.damageMult * mod.dmg;
    let crit = !!o.forceCrit || att.buffs.allCrit > 0 || this.rng() < Math.min(PVP.critCap, s.critChance + (o.critBonus ?? 0));
    if (!o.dot && !att.firstHit) {
      att.firstHit = true;
      if (this.has(att, "Your first attack each fight always crits")) crit = true;
    }
    if (o.dot) crit = false;
    if (crit) dmg *= Math.min(PVP.critMultCap, s.critMult);
    if (att.buffs.damageUp > 0) dmg *= 1.4;
    if (att.p.cls === "rogue" && (def.slowed > 0 || def.dotTurns > 0)) dmg *= 1.2;
    if (!o.ignoreArmor) dmg *= 1 - damageReduction(def.p.stats.armor * (1 - CLASS_TRAITS[att.p.cls].armorPen), att.p.level);
    dmg *= CLASS_TRAITS[def.p.cls].damageTaken;
    if (def.defending) dmg *= PVP.defendMult;
    if (def.buffs.guard > 0) dmg *= 0.4;
    let amount = Math.max(1, Math.round(dmg));
    if (def.shield > 0) {
      const absorbed = Math.min(def.shield, amount);
      def.shield -= absorbed;
      amount -= absorbed;
    }
    def.hp -= amount;
    if (att.p.cls === "warrior" && !o.dot) def.wounded = 2;
    out.push({ t: "dmg", target: this.who(def), amount, crit, source, dot: o.dot });
    if (this.has(att, "Heal for 8% of damage dealt")) this.heal(att, amount * 0.08, out);
    if (def.hp <= 0 && !def.revived && this.has(def, "Revive once with 30% HP")) {
      def.revived = true;
      def.hp = Math.round(def.maxHp * 0.3);
      out.push({ t: "banner", text: `${def.p.name}: Extra life!` });
    }
    if (def.p.cls === "warrior" && !def.secondWind && def.hp > 0 && def.hp < def.maxHp * 0.3) {
      def.secondWind = true;
      this.heal(def, def.maxHp * 0.25, out);
      out.push({ t: "banner", text: `${def.p.name}: Second Wind!` });
    }
    return amount;
  }

  private heal(s: Side, amount: number, out: BattleEvent[]) {
    const real = Math.max(0, Math.min(s.maxHp - s.hp, Math.round(amount * PVP.healMult * (s.wounded > 0 ? 1 - PVP.mortalWounds : 1))));
    s.hp += real;
    if (real > 0 && s === this.a) out.push({ t: "heal", target: "hero", amount: real });
    if (s.p.cls === "shaman" && amount > 0) s.shield = Math.min(s.maxHp * 0.2, s.shield + Math.round(real * PVP.ancestralGuard));
  }

  private cast(s: Side, i: number, out: BattleEvent[]) {
    const ab = s.skills[i];
    const def = this.other(s);
    s.mp -= ab.mana;
    s.cooldowns[i] = this.cooldownTurns(s, i) + 1;
    if (s === this.a) out.push({ t: "action", action: `s${i}` as Action, name: ab.name });
    else out.push({ t: "banner", text: `${s.p.name}: ${ab.icon} ${ab.name}` }, { t: "attack", source: "boss" });
    const power = 1 + (s.p.specDmg[ab.spec] ?? 0);
    let forceCrit = false;
    if (s.p.cls === "wizard" && ++s.spells % 4 === 0) forceCrit = true;
    let dealt = 0;
    const trait = CLASS_TRAITS[s.p.cls];
    const ops = [...(ab.ops as AbilityOp[])];
    if (trait.shock && ops.some((o) => o.op === "hit")) ops.push({ op: "proc", chance: trait.shock, label: "⚡ Static Shock!", then: { op: "stun", turns: 1 } });
    for (let o of ops) {
      if (o.op === "proc") {
        if (this.rng() >= o.chance * trait.procMult * PVP.procMult) continue;
        out.push({ t: "banner", text: o.label });
        o = o.then;
      }
      switch (o.op) {
        case "hit": {
          let mult = o.mult * power;
          if (o.execute && def.hp < def.maxHp * 0.35) mult *= 2;
          if (o.vsSlowed && def.slowed > 0) mult *= 2;
          for (let k = 0; k < (o.times ?? 1); k++) {
            dealt += this.hit(s, mult, ab.kind, ab.name, out, { critBonus: o.critBonus, ignoreArmor: o.ignoreArmor, forceCrit: forceCrit && k === 0 });
            mult *= o.decay ?? 1;
          }
          break;
        }
        case "dot":
          def.dotDmg = Math.max(def.dotTurns > 0 ? def.dotDmg : 0, o.mult * power);
          def.dotTurns = Math.max(def.dotTurns, o.turns);
          break;
        case "slow":
          def.slowed = Math.max(def.slowed, o.turns);
          break;
        case "stun":
          // stuns are shorter in PvP: one lost turn, and not twice in a row
          if (def.stunned === 0 && this.rng() < PVP.stunChance) {
            def.stunned = 1;
            out.push({ t: "stunned", target: this.who(def) });
          }
          break;
        case "interrupt":
          break;
        case "buff":
          s.buffs[o.buff] = Math.max(s.buffs[o.buff], o.turns + 1);
          break;
        case "heal":
          this.heal(s, s.maxHp * o.pct, out);
          break;
        case "lifesteal":
          this.heal(s, dealt * o.pct, out);
          break;
        case "shield":
          s.shield = Math.min(s.maxHp, s.shield + Math.round(s.maxHp * o.pct * PVP.healMult));
          if (s === this.a) out.push({ t: "shield", amount: Math.round(s.maxHp * o.pct) });
          break;
        case "mana":
          s.mp = Math.min(s.maxMp, s.mp + s.maxMp * o.pct);
          break;
      }
    }
  }

  private act1(s: Side, a: Action, out: BattleEvent[]) {
    if (!this.canUse(s, a)) a = "attack";
    if (a === "attack") {
      if (s === this.a) out.push({ t: "action", action: "attack", name: "Attack" });
      out.push({ t: "attack", source: s === this.a ? "hero" : "boss" });
      this.hit(s, 1.2, s.p.cls === "wizard" || s.p.cls === "shaman" ? "magic" : "physical", "Attack", out);
    } else if (a === "defend") {
      s.defending = true;
      s.mp = Math.min(s.maxMp, s.mp + s.maxMp * 0.1);
      out.push(s === this.a ? { t: "action", action: "defend", name: "Defend" } : { t: "banner", text: `${s.p.name} defends` });
      if (s === this.a) out.push({ t: "defend" });
    } else if (a === "potion") {
      s.potions--;
      out.push(s === this.a ? { t: "action", action: "potion", name: "Potion" } : { t: "banner", text: `${s.p.name} drinks a potion` });
      this.heal(s, s.maxHp * 0.3, out);
    } else this.cast(s, Number(a[1]), out);
  }

  /** hunter wolf (class companion) */
  private pets(s: Side, out: BattleEvent[]) {
    if (s.p.cls !== "hunter" || this.other(s).hp <= 0) return;
    const hits = s.buffs.petFrenzy > 0 ? 2 : 1;
    if (s === this.a) out.push({ t: "attack", source: "pet" });
    for (let k = 0; k < hits; k++) this.hit(s, PVP.wolfStrike * (1 + s.p.level * 0.02), "physical", "pet", out);
  }

  private turnOf(s: Side, action: Action, out: BattleEvent[]) {
    out.push({ t: "turn", who: s === this.a ? "hero" : "boss", turn: this.turn });
    s.defending = false;
    if (s.dotTurns > 0) {
      this.hit(this.other(s), s.dotDmg, "physical", "Poison", out, { dot: true });
      s.dotTurns--;
    }
    if (s.hp <= 0) return;
    if (s.stunned > 0) {
      s.stunned--;
      out.push({ t: "stunned", target: this.who(s) });
      return;
    }
    if (s.slowed > 0 && this.rng() < PVP.slowStumble) {
      out.push({ t: "banner", text: `${s.p.name} is slowed and stumbles!` });
      return;
    }
    this.act1(s, action, out);
    this.pets(s, out);
  }

  private endRound() {
    for (const s of [this.a, this.b]) {
      if (s.buffs.regen > 0 && s.hp > 0) this.heal(s, s.maxHp * PVP.regenPct, []);
      for (const k of Object.keys(s.buffs) as BuffId[]) if (s.buffs[k] > 0) s.buffs[k]--;
      s.cooldowns = s.cooldowns.map((c) => Math.max(0, c - 1));
      s.mp = Math.min(s.maxMp, s.mp + s.maxMp * 0.06 + 2);
      if (s.slowed > 0) s.slowed--;
      if (s.wounded > 0) s.wounded--;
    }
    this.turn++;
  }

  private check(out: BattleEvent[]) {
    if (this.b.hp <= 0) this.result = "win";
    else if (this.a.hp <= 0) this.result = "loss";
    else if (this.turn > PVP.maxTurns) this.result = this.a.hp / this.a.maxHp >= this.b.hp / this.b.maxHp ? "win" : "loss";
    if (this.result) {
      out.push({ t: "death", target: this.result === "win" ? "boss" : "hero" });
      out.push({ t: "end", result: this.result });
    }
    return !!this.result;
  }

  /** One round: A acts (player input), then the ghost B acts. */
  act(action: Action): BattleEvent[] {
    const out: BattleEvent[] = [];
    if (this.over) return out;
    this.turnOf(this.a, action, out);
    if (this.check(out)) return out;
    this.turnOf(this.b, ghostChoice(this, this.b, this.a), out);
    if (this.check(out)) return out;
    this.endRound();
    this.check(out);
    return out;
  }

  /** for the auto-player (sims) */
  sideA() {
    return this.a;
  }
}

function value(s: AbilityDef) {
  return s.ops.reduce((v, o) => v + (o.op === "hit" ? o.mult * (o.times ?? 1) : o.op === "dot" ? o.mult * o.turns : o.op === "buff" && (o.buff === "damageUp" || o.buff === "allCrit") ? 1.5 : 0), 0) / Math.max(1, s.cd);
}
const isDefensive = (s: AbilityDef) => s.ops.some((o) => (o.op === "buff" && (o.buff === "guard" || o.buff === "dodge")) || o.op === "shield");
const isHeal = (s: AbilityDef) => s.ops.some((o) => o.op === "heal" && o.pct >= 0.2);

/** Ghost AI (also used to auto-play side A in sims): heal when low, defend vs the foe's big ability, else best damage. */
export function ghostChoice(b: PvpBattle, me: Side, foe: Side): Action {
  const slots = me.skills.map((s, i) => ({ s, a: `s${i}` as Action })).filter(({ a }) => b.canUse(me, a));
  if (me.hp < me.maxHp * 0.35) {
    const heal = slots.find(({ s }) => isHeal(s));
    if (heal) return heal.a;
    if (b.canUse(me, "potion")) return "potion";
  }
  // the foe's capstone is ready → brace
  const foeBig = foe.skills.findIndex((s) => s.tier === "capstone");
  if (foeBig >= 0 && foe.cooldowns[foeBig] === 0 && foe.mp >= foe.skills[foeBig].mana && me.buffs.guard === 0 && me.buffs.dodge === 0) {
    const d = slots.find(({ s }) => isDefensive(s));
    if (d) return d.a;
  }
  const best = slots.filter(({ s }) => !isDefensive(s) && !isHeal(s)).sort((x, y) => value(y.s) - value(x.s))[0];
  return best?.a ?? "attack";
}

export function autoDuel(seed: number, a: HeroProfile, b: HeroProfile) {
  const battle = new PvpBattle(seed, a, b);
  const inputs: InputLog = [];
  while (!battle.over) {
    const act = ghostChoice(battle, battle.a, battle.b);
    inputs.push(act);
    battle.act(act);
  }
  return { result: battle.result!, turns: battle.turn, inputs };
}

export function replayDuel(seed: number, a: HeroProfile, b: HeroProfile, inputs: InputLog) {
  const battle = new PvpBattle(seed, a, b);
  for (const act of inputs) if (!battle.over) battle.act(act);
  // running out of inputs before the end means the duel wasn't finished: a loss
  return { result: battle.result ?? ("loss" as const), turns: battle.turn };
}
