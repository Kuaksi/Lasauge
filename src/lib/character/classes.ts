import type { HeroClass } from "@/generated/prisma/enums";

export type ClassId = "wizard" | "rogue" | "warrior" | "shaman" | "hunter";
export const CLASS_IDS: ClassId[] = ["wizard", "rogue", "warrior", "shaman", "hunter"];
export type PrimaryStat = "str" | "agi" | "int" | "spi";
export type ArmorFamily = "cloth" | "leather" | "plate";

export interface ClassDef {
  id: ClassId;
  name: string;
  pitch: string;
  role: string;
  primary: PrimaryStat;
  armor: ArmorFamily;
  weaponBase: string;
  color: string;
  icon: string;
  /** 0–5 values for the stat radar: Damage, Defense, Health, Speed, Sustain, Utility. */
  radar: [number, number, number, number, number, number];
  skills: { name: string; desc: string }[];
  passive: { name: string; desc: string };
}

export const CLASSES: Record<ClassId, ClassDef> = {
  wizard: {
    id: "wizard",
    name: "Wizard",
    pitch: "Glass-cannon spellcaster who melts bosses before they blink.",
    role: "Highest burst damage, lowest HP",
    primary: "int",
    armor: "cloth",
    weaponBase: "Staff",
    color: "#6f8cff",
    icon: "🔮",
    radar: [5, 1, 1, 3, 1, 3],
    skills: [
      { name: "Fireball", desc: "Hurl a fireball for heavy fire damage." },
      { name: "Frost Nova", desc: "Freeze the enemy, slowing its attacks." },
      { name: "Arcane Barrage", desc: "Five quick arcane bolts." },
    ],
    passive: { name: "Mana Surge", desc: "Every 4th spell is a guaranteed crit." },
  },
  rogue: {
    id: "rogue",
    name: "Rogue",
    pitch: "Daggers, poison and shadows. Strike first, strike twice.",
    role: "High crit and dodge, damage over time",
    primary: "agi",
    armor: "leather",
    weaponBase: "Dual Daggers",
    color: "#9b5ce6",
    icon: "🗡",
    radar: [4, 2, 2, 5, 1, 3],
    skills: [
      { name: "Backstab", desc: "A vicious strike with +50% crit chance." },
      { name: "Poison Blade", desc: "Coat your blades: poison damage over time." },
      { name: "Smoke Bomb", desc: "Vanish in smoke: dodge most attacks for a few seconds." },
    ],
    passive: { name: "Opportunist", desc: "Deal +20% damage to slowed or poisoned enemies." },
  },
  warrior: {
    id: "warrior",
    name: "Warrior",
    pitch: "Armored frontliner. Takes the hit, gives it back.",
    role: "Highest HP and armor, steady damage",
    primary: "str",
    armor: "plate",
    weaponBase: "Sword & Shield",
    color: "#d6453c",
    icon: "🛡",
    radar: [3, 5, 5, 2, 2, 2],
    skills: [
      { name: "Cleave", desc: "A wide swing that hits every enemy." },
      { name: "Shield Wall", desc: "Reduce damage taken by 60% for a few seconds." },
      { name: "Battle Cry", desc: "Boost your attack damage for a while." },
    ],
    passive: { name: "Second Wind", desc: "Heal 25% HP once when dropping below 30%." },
  },
  shaman: {
    id: "shaman",
    name: "Shaman",
    pitch: "Elemental caster and healer who never stays down.",
    role: "Sustain: heals, totems, chain lightning",
    primary: "spi",
    armor: "cloth",
    weaponBase: "Totem Mace",
    color: "#3fbfa0",
    icon: "⚡",
    radar: [3, 2, 3, 2, 5, 4],
    skills: [
      { name: "Chain Lightning", desc: "Lightning that jumps between enemies." },
      { name: "Healing Totem", desc: "Plant a totem that heals you over time." },
      { name: "Earthbind", desc: "Root and slow the enemy." },
    ],
    passive: { name: "Ancestral Guard", desc: "Heals also grant a small damage shield." },
  },
  hunter: {
    id: "hunter",
    name: "Hunter",
    pitch: "Bow in hand, loyal beast at your side.",
    role: "Ranged damage plus a pet that attacks on its own",
    primary: "agi",
    armor: "leather",
    weaponBase: "Bow",
    color: "#5fae3a",
    icon: "🏹",
    radar: [4, 2, 3, 4, 2, 4],
    skills: [
      { name: "Aimed Shot", desc: "A slow, powerful shot." },
      { name: "Multi-Shot", desc: "Fire arrows at every enemy." },
      { name: "Call Pet", desc: "Your pet (wolf, hawk or boar) unleashes a frenzy." },
    ],
    passive: { name: "Pack Bond", desc: "Your pet deals more damage as you level." },
  },
};

export function toDbClass(id: ClassId): HeroClass {
  return id.toUpperCase() as HeroClass;
}
export function fromDbClass(c: HeroClass | string): ClassId {
  return c.toLowerCase() as ClassId;
}
