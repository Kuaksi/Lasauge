/**
 * Every combat ability in the game. Each class has 3 starting abilities and 5 specializations with
 * 3 abilities each (unlocked in the talent tree). A hero equips up to 4 learned abilities for battle.
 * Abilities are data: a list of ops the battle engine interprets, so balance lives here.
 */
import type { ClassId } from "@/lib/character/classes";

export type DamageKind = "physical" | "magic";
export type BuffId = "guard" | "dodge" | "damageUp" | "allCrit" | "petFrenzy" | "regen";

export const BUFFS: Record<BuffId, { name: string; icon: string; desc: string }> = {
  guard: { name: "Guard", icon: "🛡", desc: "−60% damage taken" },
  dodge: { name: "Evasion", icon: "💨", desc: "Dodge 80% of attacks" },
  damageUp: { name: "Empowered", icon: "📯", desc: "+40% damage" },
  allCrit: { name: "Marked", icon: "☠", desc: "Every hit crits" },
  petFrenzy: { name: "Frenzy", icon: "🐺", desc: "Pets strike twice and take breath attacks" },
  regen: { name: "Renew", icon: "🌿", desc: "Heal 10% HP each turn" },
};

export type AbilityOp =
  /** damage: `mult` × attack, `times` hits, each next hit × `decay`; `execute` doubles below 35% boss HP; `vsSlowed` doubles vs slowed */
  | { op: "hit"; mult: number; times?: number; decay?: number; critBonus?: number; ignoreArmor?: boolean; execute?: boolean; vsSlowed?: boolean }
  /** damage over time: `mult` × attack each turn for `turns` turns */
  | { op: "dot"; mult: number; turns: number }
  | { op: "slow"; turns: number }
  | { op: "stun"; turns: number }
  /** cancels a charging breath/root attack (not slams) */
  | { op: "interrupt" }
  | { op: "buff"; buff: BuffId; turns: number }
  /** heal % of max HP */
  | { op: "heal"; pct: number }
  /** heal % of the damage this ability dealt */
  | { op: "lifesteal"; pct: number }
  /** absorb shield, % of max HP */
  | { op: "shield"; pct: number }
  /** restore % of max MP */
  | { op: "mana"; pct: number }
  /** a side-effect that happens with `chance` (wizards ×1.6); `label` is shown when it triggers */
  | { op: "proc"; chance: number; label: string; then: AbilityOp };

export interface AbilityDef {
  id: string;
  name: string;
  icon: string;
  cls: ClassId;
  /** spec id (talent damage bonuses apply), every ability belongs to one */
  spec: string;
  /** "base" = known from level 1, "a"/"b" = spec abilities, "capstone" = the spec's huge finisher */
  tier: "base" | "a" | "b" | "capstone";
  cd: number;
  mana: number;
  kind: DamageKind;
  desc: string;
  ops: AbilityOp[];
  /** answers a charged boss attack (for hints and the auto-player) */
  counter?: "interrupt" | "dodge" | "reduce" | "taunt";
}

type Def = Omit<AbilityDef, "cls" | "spec" | "tier" | "kind"> & { kind?: DamageKind };
const hit = (mult: number, x: Partial<Extract<AbilityOp, { op: "hit" }>> = {}): AbilityOp => ({ op: "hit", mult, ...x });
const dot = (mult: number, turns: number): AbilityOp => ({ op: "dot", mult, turns });
const buff = (b: BuffId, turns: number): AbilityOp => ({ op: "buff", buff: b, turns });
const freeze = (chance: number): AbilityOp => ({ op: "proc", chance, label: "❄ Frozen!", then: { op: "stun", turns: 1 } });
const burn = (chance: number, mult = 0.5): AbilityOp => ({ op: "proc", chance, label: "🔥 Burning!", then: { op: "dot", mult, turns: 3 } });
const curse = (chance: number, mult = 0.5): AbilityOp => ({ op: "proc", chance, label: "💀 Cursed!", then: { op: "dot", mult, turns: 3 } });
const blind = (chance: number): AbilityOp => ({ op: "proc", chance, label: "☀ Blinded!", then: { op: "stun", turns: 1 } });

export interface SpecDef {
  id: string;
  cls: ClassId;
  name: string;
  icon: string;
  color: string;
  blurb: string;
  abilities: [Def, Def, Def];
}

/** Starting abilities: [spec id, ability]. */
const BASE: Record<ClassId, [string, Def][]> = {
  wizard: [
    ["fire", { id: "fireball", name: "Fireball", icon: "🔥", cd: 2, mana: 18, desc: "Heavy fire damage. 30% chance to set the enemy burning.", ops: [hit(2.6), burn(0.3)] }],
    ["frost", { id: "frost-nova", name: "Frost Nova", icon: "❄", cd: 4, mana: 22, desc: "Damage + slow. Interrupts a charging boss. 40% chance to freeze it for a turn.", ops: [hit(1.2), { op: "slow", turns: 2 }, { op: "interrupt" }, freeze(0.4)], counter: "interrupt" }],
    ["arcane", { id: "arcane-barrage", name: "Arcane Barrage", icon: "✨", cd: 3, mana: 20, desc: "Five quick arcane bolts. 25% chance of an Arcane Surge (+40% damage next turn).", ops: [hit(0.62, { times: 5 }), { op: "proc", chance: 0.25, label: "✨ Arcane Surge!", then: buff("damageUp", 1) }] }],
  ],
  rogue: [
    ["assassin", { id: "backstab", name: "Backstab", icon: "🗡", cd: 2, mana: 12, desc: "Big hit with +50% crit chance.", ops: [hit(2.4, { critBonus: 0.5 })] }],
    ["venom", { id: "poison-blade", name: "Poison Blade", icon: "🧪", cd: 3, mana: 15, desc: "Poison damage every turn for 4 turns.", ops: [hit(0.9), dot(0.7, 4)] }],
    ["shadow", { id: "smoke-bomb", name: "Smoke Bomb", icon: "💨", cd: 4, mana: 15, desc: "Dodge most attacks for 2 turns.", ops: [buff("dodge", 2)], counter: "dodge" }],
  ],
  warrior: [
    ["arms", { id: "cleave", name: "Cleave", icon: "🪓", cd: 2, mana: 10, desc: "A heavy cleaving strike.", ops: [hit(2.1)] }],
    ["guardian", { id: "shield-wall", name: "Shield Wall", icon: "🛡", cd: 4, mana: 12, desc: "−60% damage taken for 2 turns.", ops: [buff("guard", 2)], counter: "reduce" }],
    ["warlord", { id: "battle-cry", name: "Battle Cry", icon: "📯", cd: 5, mana: 15, desc: "+40% damage for 3 turns.", ops: [buff("damageUp", 3)] }],
  ],
  shaman: [
    ["storm", { id: "chain-lightning", name: "Chain Lightning", icon: "⚡", cd: 2, mana: 18, desc: "Lightning that strikes 3 times, weaker each jump.", ops: [hit(1.8, { times: 3, decay: 0.6 })] }],
    ["water", { id: "healing-totem", name: "Healing Totem", icon: "🌿", cd: 4, mana: 25, desc: "Heal 10% HP each turn for 4 turns.", ops: [buff("regen", 4)] }],
    ["earth", { id: "earthbind", name: "Earthbind", icon: "🪨", cd: 4, mana: 15, desc: "Damage + slow. Interrupts a charging boss.", ops: [hit(0.8), { op: "slow", turns: 2 }, { op: "interrupt" }], counter: "interrupt" }],
  ],
  hunter: [
    ["marksman", { id: "aimed-shot", name: "Aimed Shot", icon: "🎯", cd: 2, mana: 15, desc: "A precise, powerful shot.", ops: [hit(3)] }],
    ["volley", { id: "multi-shot", name: "Multi-Shot", icon: "🏹", cd: 3, mana: 18, desc: "A volley of 3 arrows.", ops: [hit(0.75, { times: 3 })] }],
    ["beast", { id: "call-pet", name: "Call Pet", icon: "🐺", cd: 4, mana: 15, desc: "Pets frenzy for 2 turns and take breath attacks.", ops: [buff("petFrenzy", 2)], counter: "taunt" }],
  ],
};

export const SPECS: Record<ClassId, SpecDef[]> = {
  wizard: [
    { id: "fire", cls: "wizard", name: "Fire Mage", icon: "🔥", color: "#ff7a3d", blurb: "Burning damage over time and huge explosions.", abilities: [
      { id: "scorch", name: "Scorch", icon: "🔥", cd: 1, mana: 10, desc: "Quick flame + a small burn.", ops: [hit(1.5), dot(0.3, 3)] },
      { id: "flame-pillar", name: "Flame Pillar", icon: "🌋", cd: 4, mana: 26, desc: "Pillar of fire that burns for 4 turns. 25% chance to stagger (skip a turn).", ops: [hit(2.2), dot(0.6, 4), { op: "proc", chance: 0.25, label: "🔥 Staggered!", then: { op: "stun", turns: 1 } }] },
      { id: "meteor", name: "Meteor", icon: "☄", cd: 7, mana: 40, desc: "A meteor for massive fire damage and a lasting burn.", ops: [hit(6.5), dot(0.8, 3)] },
    ] },
    { id: "frost", cls: "wizard", name: "Frost Mage", icon: "❄", color: "#7fd3ff", blurb: "Slows, freezes and shatters.", abilities: [
      { id: "ice-lance", name: "Ice Lance", icon: "🧊", cd: 2, mana: 14, desc: "Double damage against slowed enemies. 30% chance to freeze.", ops: [hit(1.8, { vsSlowed: true }), freeze(0.3)] },
      { id: "ice-barrier", name: "Ice Barrier", icon: "🛡", cd: 5, mana: 24, desc: "Absorb shield of 30% HP and Guard for 1 turn.", ops: [{ op: "shield", pct: 0.3 }, buff("guard", 1)], counter: "reduce" },
      { id: "blizzard", name: "Blizzard", icon: "🌨", cd: 7, mana: 42, desc: "Six icy strikes, then freeze the boss solid.", ops: [hit(0.95, { times: 6 }), { op: "slow", turns: 3 }, { op: "stun", turns: 1 }, { op: "interrupt" }], counter: "interrupt" },
    ] },
    { id: "arcane", cls: "wizard", name: "Arcane Mage", icon: "✨", color: "#c58bff", blurb: "Raw magic, mana tricks, one enormous blast.", abilities: [
      { id: "arcane-missiles", name: "Arcane Missiles", icon: "💫", cd: 2, mana: 16, desc: "Five homing missiles. 25% chance to refund 10% MP.", ops: [hit(0.52, { times: 5 }), { op: "proc", chance: 0.25, label: "✨ Clearcasting!", then: { op: "mana", pct: 0.1 } }] },
      { id: "evocation", name: "Evocation", icon: "🔮", cd: 6, mana: 0, desc: "Restore 50% MP and empower your spells for 2 turns.", ops: [{ op: "mana", pct: 0.5 }, buff("damageUp", 2)] },
      { id: "arcane-cataclysm", name: "Arcane Cataclysm", icon: "🌌", cd: 7, mana: 45, desc: "A blinding arcane explosion.", ops: [hit(7.5)] },
    ] },
    { id: "dark", cls: "wizard", name: "Dark Mage", icon: "🌑", color: "#8e5bb5", blurb: "Curses and life-draining shadow.", abilities: [
      { id: "shadow-bolt", name: "Shadow Bolt", icon: "🌑", cd: 2, mana: 16, desc: "Shadow damage; heal for 15% of it. 30% chance to curse.", ops: [hit(2.4), { op: "lifesteal", pct: 0.15 }, curse(0.3)] },
      { id: "curse-of-agony", name: "Curse of Agony", icon: "💀", cd: 4, mana: 20, desc: "A curse that deals heavy damage over 5 turns.", ops: [dot(0.85, 5)] },
      { id: "void-eruption", name: "Void Eruption", icon: "🕳", cd: 7, mana: 42, desc: "Rip open the void: huge damage, a lingering curse, heal 25% of the hit.", ops: [hit(4.5), { op: "lifesteal", pct: 0.25 }, dot(1, 3)] },
    ] },
    { id: "light", cls: "wizard", name: "Light Mage", icon: "☀", color: "#ffe07a", blurb: "Holy fire that heals and protects.", abilities: [
      { id: "holy-smite", name: "Holy Smite", icon: "✝", cd: 2, mana: 16, desc: "Holy damage and heal 6% HP. 25% chance to blind (skip a turn).", ops: [hit(2.2), { op: "heal", pct: 0.06 }, blind(0.25)] },
      { id: "divine-shield", name: "Divine Shield", icon: "🔆", cd: 6, mana: 26, desc: "Absorb shield of 40% HP.", ops: [{ op: "shield", pct: 0.4 }], counter: "reduce" },
      { id: "judgment-ray", name: "Judgment Ray", icon: "🌟", cd: 7, mana: 42, desc: "A beam of pure light; heal 25% HP.", ops: [hit(5.5), { op: "heal", pct: 0.25 }] },
    ] },
  ],
  rogue: [
    { id: "assassin", cls: "rogue", name: "Assassin", icon: "🗡", color: "#e04f6a", blurb: "Crits, marks and executions.", abilities: [
      { id: "ambush", name: "Ambush", icon: "🔪", cd: 3, mana: 16, desc: "Heavy strike with +30% crit chance.", ops: [hit(3, { critBonus: 0.3 })] },
      { id: "death-mark", name: "Death Mark", icon: "☠", cd: 6, mana: 25, desc: "Every hit crits for 3 turns.", ops: [buff("allCrit", 3)] },
      { id: "assassinate", name: "Assassinate", icon: "⚰", cd: 7, mana: 38, desc: "Huge hit — double damage below 35% boss HP.", ops: [hit(5, { execute: true })] },
    ] },
    { id: "venom", cls: "rogue", name: "Venomancer", icon: "🧪", color: "#7bdc4a", blurb: "Stacking poisons that melt anything.", abilities: [
      { id: "envenom", name: "Envenom", icon: "🐍", cd: 2, mana: 12, desc: "Strike and poison for 3 turns.", ops: [hit(1.4), dot(0.5, 3)] },
      { id: "toxic-cloud", name: "Toxic Cloud", icon: "☁", cd: 4, mana: 20, desc: "A choking cloud: poison for 4 turns and slow.", ops: [dot(1, 4), { op: "slow", turns: 2 }] },
      { id: "plague-strike", name: "Plague Strike", icon: "🦠", cd: 7, mana: 36, desc: "Infect the boss with a deadly plague.", ops: [hit(3), dot(1.6, 5)] },
    ] },
    { id: "shadow", cls: "rogue", name: "Shadowblade", icon: "🌘", color: "#6b6ccf", blurb: "Strike from the shadows, never get hit.", abilities: [
      { id: "shadowstep", name: "Shadowstep", icon: "👣", cd: 3, mana: 15, desc: "Strike and slip away (dodge 1 turn).", ops: [hit(2.2), buff("dodge", 1)], counter: "dodge" },
      { id: "vanish", name: "Vanish", icon: "🫥", cd: 5, mana: 20, desc: "Vanish: dodge 2 turns and +40% damage.", ops: [buff("dodge", 2), buff("damageUp", 2)], counter: "dodge" },
      { id: "shadow-dance", name: "Shadow Dance", icon: "🌀", cd: 7, mana: 38, desc: "Six strikes from the shadows, then vanish.", ops: [hit(0.9, { times: 6 }), buff("dodge", 2)], counter: "dodge" },
    ] },
    { id: "duelist", cls: "rogue", name: "Duelist", icon: "⚔", color: "#f2a33a", blurb: "Fast blades, endless combos.", abilities: [
      { id: "riposte", name: "Riposte", icon: "🤺", cd: 2, mana: 12, desc: "Two quick slashes.", ops: [hit(1.3, { times: 2 })] },
      { id: "flurry", name: "Flurry", icon: "💨", cd: 3, mana: 18, desc: "Five lightning-fast cuts.", ops: [hit(0.62, { times: 5 })] },
      { id: "thousand-cuts", name: "Thousand Cuts", icon: "✴", cd: 7, mana: 38, desc: "Nine strikes in a blur.", ops: [hit(0.75, { times: 9 })] },
    ] },
    { id: "trickster", cls: "rogue", name: "Trickster", icon: "🃏", color: "#3ec7b4", blurb: "Bombs, traps and dirty tricks.", abilities: [
      { id: "caltrops", name: "Caltrops", icon: "📌", cd: 3, mana: 12, desc: "Spikes that hurt and slow.", ops: [hit(1.3), { op: "slow", turns: 2 }] },
      { id: "flashbang", name: "Flashbang", icon: "💥", cd: 4, mana: 16, desc: "Stun the boss for a turn and interrupt its charge.", ops: [hit(0.5), { op: "stun", turns: 1 }, { op: "interrupt" }], counter: "interrupt" },
      { id: "grand-heist", name: "Grand Heist", icon: "💰", cd: 7, mana: 30, desc: "Rob the boss blind: big hit, steal 40% MP and 15% HP.", ops: [hit(4.5), { op: "mana", pct: 0.4 }, { op: "heal", pct: 0.15 }] },
    ] },
  ],
  warrior: [
    { id: "arms", cls: "warrior", name: "Arms", icon: "🪓", color: "#d6453c", blurb: "Huge two-handed swings.", abilities: [
      { id: "mortal-strike", name: "Mortal Strike", icon: "⚔", cd: 2, mana: 12, desc: "A crushing strike.", ops: [hit(2.6)] },
      { id: "overpower", name: "Overpower", icon: "💢", cd: 3, mana: 15, desc: "Massive blow with +25% crit chance.", ops: [hit(3.1, { critBonus: 0.25 })] },
      { id: "execute", name: "Execute", icon: "🩸", cd: 7, mana: 30, desc: "Finish them — double damage below 35% boss HP.", ops: [hit(5, { execute: true })] },
    ] },
    { id: "fury", cls: "warrior", name: "Fury", icon: "😡", color: "#ff6b3d", blurb: "Rage, frenzy and lifesteal.", abilities: [
      { id: "bloodthirst", name: "Bloodthirst", icon: "🩸", cd: 2, mana: 12, desc: "Strike and heal for 20% of the damage.", ops: [hit(2.2), { op: "lifesteal", pct: 0.2 }] },
      { id: "rampage", name: "Rampage", icon: "💥", cd: 4, mana: 20, desc: "Four furious hits.", ops: [hit(0.95, { times: 4 })] },
      { id: "bladestorm", name: "Bladestorm", icon: "🌀", cd: 7, mana: 32, desc: "Spin for 5 hits, healing 15% of the damage.", ops: [hit(1.35, { times: 5 }), { op: "lifesteal", pct: 0.15 }] },
    ] },
    { id: "guardian", cls: "warrior", name: "Guardian", icon: "🛡", color: "#9aa6b8", blurb: "Unbreakable defense.", abilities: [
      { id: "shield-bash", name: "Shield Bash", icon: "🔨", cd: 3, mana: 12, desc: "Bash and interrupt a charging boss.", ops: [hit(1.4), { op: "interrupt" }], counter: "interrupt" },
      { id: "last-stand", name: "Last Stand", icon: "❤", cd: 6, mana: 20, desc: "Heal 30% HP and Guard for 2 turns.", ops: [{ op: "heal", pct: 0.3 }, buff("guard", 2)], counter: "reduce" },
      { id: "unbreakable", name: "Unbreakable", icon: "🏰", cd: 7, mana: 30, desc: "Guard 3 turns, 35% HP shield, and a shield slam.", ops: [buff("guard", 3), { op: "shield", pct: 0.35 }, hit(2.5)], counter: "reduce" },
    ] },
    { id: "warlord", cls: "warrior", name: "Warlord", icon: "🚩", color: "#e8b93c", blurb: "Shouts, banners and momentum.", abilities: [
      { id: "commanding-shout", name: "Commanding Shout", icon: "📣", cd: 5, mana: 18, desc: "Renew: heal 10% HP for 3 turns.", ops: [buff("regen", 3)] },
      { id: "rallying-charge", name: "Rallying Charge", icon: "🐎", cd: 3, mana: 10, desc: "Charge in and recover 15% MP.", ops: [hit(2.2), { op: "mana", pct: 0.15 }] },
      { id: "war-banner", name: "War Banner", icon: "🚩", cd: 7, mana: 30, desc: "+40% damage for 4 turns, crit everything next turn, heal 20%.", ops: [buff("damageUp", 4), buff("allCrit", 1), { op: "heal", pct: 0.2 }] },
    ] },
    { id: "crusader", cls: "warrior", name: "Crusader", icon: "✝", color: "#ffe07a", blurb: "Holy steel that heals as it strikes.", abilities: [
      { id: "crusader-strike", name: "Crusader Strike", icon: "⚜", cd: 2, mana: 12, desc: "Holy strike, heal 5% HP.", ops: [hit(2.2), { op: "heal", pct: 0.05 }] },
      { id: "holy-ward", name: "Holy Ward", icon: "🔆", cd: 5, mana: 20, desc: "Absorb shield of 30% HP.", ops: [{ op: "shield", pct: 0.3 }], counter: "reduce" },
      { id: "divine-storm", name: "Divine Storm", icon: "🌟", cd: 7, mana: 32, desc: "A whirl of holy light: 4 hits, heal 30% HP.", ops: [hit(1.5, { times: 4 }), { op: "heal", pct: 0.3 }] },
    ] },
  ],
  shaman: [
    { id: "storm", cls: "shaman", name: "Stormcaller", icon: "⚡", color: "#7fb8ff", blurb: "Lightning and thunder.", abilities: [
      { id: "lightning-bolt", name: "Lightning Bolt", icon: "🌩", cd: 1, mana: 12, desc: "A fast bolt.", ops: [hit(1.6)] },
      { id: "thunder-clap", name: "Thunder Clap", icon: "💥", cd: 4, mana: 20, desc: "Damage and stun for 1 turn.", ops: [hit(1.8), { op: "stun", turns: 1 }, { op: "interrupt" }], counter: "interrupt" },
      { id: "thunderstorm", name: "Thunderstorm", icon: "⛈", cd: 7, mana: 40, desc: "Huge damage; heal for 30% of it. 30% chance to stun.", ops: [hit(4.6), { op: "lifesteal", pct: 0.3 }, { op: "proc", chance: 0.3, label: "⚡ Shocked!", then: { op: "stun", turns: 1 } }] },
    ] },
    { id: "earth", cls: "shaman", name: "Earthwarden", icon: "🪨", color: "#b08a5a", blurb: "Stone shields and earthquakes.", abilities: [
      { id: "stone-fist", name: "Stone Fist", icon: "✊", cd: 2, mana: 14, desc: "A fist of rock.", ops: [hit(2.3)] },
      { id: "earthen-shield", name: "Earthen Shield", icon: "🛡", cd: 5, mana: 22, desc: "Shield of 35% HP and Guard 1 turn.", ops: [{ op: "shield", pct: 0.35 }, buff("guard", 1)], counter: "reduce" },
      { id: "earthquake", name: "Earthquake", icon: "🌋", cd: 7, mana: 40, desc: "Four tremors, stun and long slow.", ops: [hit(1.25, { times: 4 }), { op: "stun", turns: 1 }, { op: "slow", turns: 3 }, { op: "interrupt" }], counter: "interrupt" },
    ] },
    { id: "water", cls: "shaman", name: "Tidecaller", icon: "🌊", color: "#3fc8ff", blurb: "Healing waters and crushing tides.", abilities: [
      { id: "riptide", name: "Riptide", icon: "💧", cd: 2, mana: 16, desc: "Splash damage and heal 12% HP.", ops: [hit(1.2), { op: "heal", pct: 0.12 }] },
      { id: "healing-wave", name: "Healing Wave", icon: "🌊", cd: 5, mana: 26, desc: "Heal 40% HP.", ops: [{ op: "heal", pct: 0.4 }] },
      { id: "tidal-wave", name: "Tidal Wave", icon: "🌊", cd: 7, mana: 40, desc: "A crushing wave; heal 30% HP and slow.", ops: [hit(4.2), { op: "heal", pct: 0.3 }, { op: "slow", turns: 2 }] },
    ] },
    { id: "flame", cls: "shaman", name: "Flamecaller", icon: "🔥", color: "#ff7a3d", blurb: "Lava and fire spirits.", abilities: [
      { id: "lava-burst", name: "Lava Burst", icon: "🌋", cd: 2, mana: 16, desc: "Molten blast, +20% crit chance.", ops: [hit(2.5, { critBonus: 0.2 })] },
      { id: "flame-shock", name: "Flame Shock", icon: "🔥", cd: 3, mana: 16, desc: "Burn for 4 turns.", ops: [hit(1), dot(0.75, 4)] },
      { id: "fire-elemental", name: "Fire Elemental", icon: "👹", cd: 7, mana: 40, desc: "Summon a fire elemental that burns the boss for 5 turns.", ops: [hit(2.5), dot(1.4, 5)] },
    ] },
    { id: "spirit", cls: "shaman", name: "Spiritwalker", icon: "👻", color: "#9fe0a0", blurb: "Ancestors and spirit wolves.", abilities: [
      { id: "spirit-wolves", name: "Spirit Wolves", icon: "🐺", cd: 3, mana: 18, desc: "Three spirit wolves bite.", ops: [hit(1, { times: 3 })] },
      { id: "ancestral-guidance", name: "Ancestral Guidance", icon: "🪶", cd: 5, mana: 22, desc: "+40% damage for 3 turns and heal 10%.", ops: [buff("damageUp", 3), { op: "heal", pct: 0.1 }] },
      { id: "ascendance", name: "Ascendance", icon: "🌠", cd: 7, mana: 40, desc: "Become a spirit: all hits crit for 2 turns, +40% damage, then strike.", ops: [buff("allCrit", 2), buff("damageUp", 3), hit(3)] },
    ] },
  ],
  hunter: [
    { id: "marksman", cls: "hunter", name: "Marksman", icon: "🎯", color: "#e8b93c", blurb: "Precise, devastating shots.", abilities: [
      { id: "steady-shot", name: "Steady Shot", icon: "➶", cd: 1, mana: 8, desc: "Quick shot that recovers 5% MP.", ops: [hit(1.6), { op: "mana", pct: 0.05 }] },
      { id: "trick-shot", name: "Trick Shot", icon: "🪃", cd: 3, mana: 18, desc: "Two ricocheting arrows, +20% crit chance.", ops: [hit(1.6, { times: 2, critBonus: 0.2 })] },
      { id: "killshot", name: "Killshot", icon: "💀", cd: 7, mana: 35, desc: "Double damage below 35% boss HP. Ignores armor.", ops: [hit(4.5, { execute: true, ignoreArmor: true })] },
    ] },
    { id: "beast", cls: "hunter", name: "Beastmaster", icon: "🐺", color: "#c98a4a", blurb: "Fight as a pack.", abilities: [
      { id: "kill-command", name: "Kill Command", icon: "🐾", cd: 2, mana: 15, desc: "Your pets maul the boss.", ops: [hit(2.3)] },
      { id: "bestial-wrath", name: "Bestial Wrath", icon: "😤", cd: 5, mana: 22, desc: "Pets frenzy 3 turns, +40% damage.", ops: [buff("petFrenzy", 3), buff("damageUp", 2)], counter: "taunt" },
      { id: "stampede", name: "Stampede", icon: "🐃", cd: 7, mana: 36, desc: "Your whole pack tramples the boss.", ops: [hit(5.2), buff("petFrenzy", 2)], counter: "taunt" },
    ] },
    { id: "trapper", cls: "hunter", name: "Trapper", icon: "🪤", color: "#7bdc4a", blurb: "Traps, bombs and control.", abilities: [
      { id: "explosive-trap", name: "Explosive Trap", icon: "💣", cd: 3, mana: 16, desc: "Boom, then burn for 3 turns.", ops: [hit(1.4), dot(0.6, 3)] },
      { id: "freezing-trap", name: "Freezing Trap", icon: "🧊", cd: 4, mana: 16, desc: "Freeze the boss for a turn and interrupt.", ops: [{ op: "stun", turns: 1 }, { op: "interrupt" }, { op: "slow", turns: 2 }], counter: "interrupt" },
      { id: "wildfire-bomb", name: "Wildfire Bomb", icon: "🧨", cd: 7, mana: 36, desc: "Massive explosion and wildfire for 4 turns.", ops: [hit(4), dot(1.2, 4)] },
    ] },
    { id: "volley", cls: "hunter", name: "Volley", icon: "🏹", color: "#7fd3ff", blurb: "Arrows. So many arrows.", abilities: [
      { id: "barrage", name: "Barrage", icon: "🏹", cd: 3, mana: 18, desc: "Six rapid arrows.", ops: [hit(0.55, { times: 6 })] },
      { id: "rapid-fire", name: "Rapid Fire", icon: "⚡", cd: 4, mana: 20, desc: "Five arrows in a second.", ops: [hit(0.75, { times: 5 })] },
      { id: "rain-of-arrows", name: "Rain of Arrows", icon: "🌧", cd: 7, mana: 38, desc: "The sky goes dark: nine arrows.", ops: [hit(0.8, { times: 9 })] },
    ] },
    { id: "wild", cls: "hunter", name: "Wildheart", icon: "🌿", color: "#3ec77b", blurb: "Nature magic: stings, healing and fury.", abilities: [
      { id: "serpent-sting", name: "Serpent Sting", icon: "🐍", cd: 2, mana: 14, desc: "Venom arrow: poison for 4 turns.", ops: [hit(1.2), dot(0.6, 4)] },
      { id: "natures-mend", name: "Nature's Mend", icon: "🍃", cd: 5, mana: 22, desc: "Heal 25% HP, then Renew for 2 turns.", ops: [{ op: "heal", pct: 0.25 }, buff("regen", 2)] },
      { id: "wrath-of-the-wild", name: "Wrath of the Wild", icon: "🌳", cd: 7, mana: 36, desc: "Nature strikes: heal 30% of the damage, +40% damage for 2 turns.", ops: [hit(3.8), { op: "lifesteal", pct: 0.3 }, buff("damageUp", 2)] },
    ] },
  ],
};

const TIERS = ["a", "b", "capstone"] as const;

function inferKind(cls: ClassId): DamageKind {
  return cls === "wizard" || cls === "shaman" ? "magic" : "physical";
}

export const ABILITIES: Record<string, AbilityDef> = {};
for (const cls of Object.keys(BASE) as ClassId[]) {
  for (const [spec, d] of BASE[cls]) ABILITIES[d.id] = { kind: inferKind(cls), ...d, cls, spec, tier: "base" };
  for (const s of SPECS[cls]) s.abilities.forEach((d, i) => (ABILITIES[d.id] = { kind: inferKind(cls), ...d, cls, spec: s.id, tier: TIERS[i] }));
}

export const BASE_ABILITIES: Record<ClassId, string[]> = Object.fromEntries(
  (Object.keys(BASE) as ClassId[]).map((c) => [c, BASE[c].map(([, d]) => d.id)]),
) as Record<ClassId, string[]>;

export const SPEC_BY_ID: Record<string, SpecDef> = Object.fromEntries(Object.values(SPECS).flat().map((s) => [`${s.cls}:${s.id}`, s]));
export const specOf = (cls: ClassId, id: string) => SPEC_BY_ID[`${cls}:${id}`];

export const LOADOUT_SIZE = 4;
