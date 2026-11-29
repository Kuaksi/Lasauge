/**
 * Ability tree. Players earn 1 ability point per level (level − 1 total) and spend them on nodes.
 * Each class has 3 branches, one per signature skill; rows unlock at levels 1/5/10/20/30/40.
 * The middle branch's last node unlocks the class's 4th (ultimate) ability.
 */
import { CLASSES, type ClassId, type PrimaryStat } from "@/lib/character/classes";
import type { BaseStats } from "./stats";

export const ROW_LEVELS = [1, 5, 10, 20, 30, 40] as const;

export type SkillId = string;

export interface SkillMods {
  dmgPct: number;
  cdPct: number;
  manaPct: number;
  effectPct: number;
}

export type TalentEffect =
  | { kind: "skill"; skill: number; field: keyof SkillMods; perRank: number }
  | { kind: "stat"; stat: keyof BaseStats; perRank: number }
  | { kind: "pct"; field: "hpPct" | "attackPct"; perRank: number }
  | { kind: "unlock" };

export interface TalentNode {
  id: string;
  name: string;
  desc: string;
  branch: 0 | 1 | 2;
  row: number;
  maxRank: number;
  reqLevel: number;
  requires: string | null;
  effect: TalentEffect;
  icon: string;
}

export const ULTIMATES: Record<ClassId, { name: string; desc: string; icon: string }> = {
  wizard: { name: "Meteor", desc: "Call down a meteor for massive fire damage.", icon: "☄" },
  rogue: { name: "Death Mark", desc: "Mark the target: all your damage crits for a few seconds.", icon: "☠" },
  warrior: { name: "Bladestorm", desc: "Spin through every enemy, hitting them repeatedly.", icon: "🌀" },
  shaman: { name: "Thunderstorm", desc: "A storm strikes all enemies and heals you for part of the damage.", icon: "⛈" },
  hunter: { name: "Stampede", desc: "Your pet and its pack trample every enemy.", icon: "🐾" },
};

const STAT_NAME: Record<PrimaryStat, string> = { str: "Strength", agi: "Agility", int: "Intellect", spi: "Spirit" };
const SKILL_ICONS: Record<ClassId, string[]> = {
  wizard: ["🔥", "❄", "✨"],
  rogue: ["🗡", "🧪", "💨"],
  warrior: ["🪓", "🛡", "📯"],
  shaman: ["⚡", "🌿", "🪨"],
  hunter: ["🎯", "🏹", "🐺"],
};

function build(cls: ClassId): TalentNode[] {
  const def = CLASSES[cls];
  const nodes: TalentNode[] = [];
  const primary = def.primary;
  for (let b = 0 as 0 | 1 | 2; b < 3; b = (b + 1) as 0 | 1 | 2) {
    const skill = def.skills[b].name;
    const icon = SKILL_ICONS[cls][b];
    const rows: Omit<TalentNode, "id" | "branch" | "row" | "reqLevel" | "requires">[] = [
      { name: `${skill} Mastery`, desc: `+8% ${skill} damage per rank.`, maxRank: 3, effect: { kind: "skill", skill: b, field: "dmgPct", perRank: 0.08 }, icon },
      b === 0
        ? { name: `Focused ${STAT_NAME[primary]}`, desc: `+3 ${STAT_NAME[primary]} per rank.`, maxRank: 3, effect: { kind: "stat", stat: primary, perRank: 3 }, icon: "💪" }
        : b === 1
          ? { name: "Toughness", desc: "+4 Stamina per rank.", maxRank: 3, effect: { kind: "stat", stat: "sta", perRank: 4 }, icon: "❤" }
          : { name: "Keen Eye", desc: "+1% Crit per rank.", maxRank: 3, effect: { kind: "stat", stat: "crit", perRank: 1 }, icon: "👁" },
      { name: `Quick ${skill}`, desc: `−8% ${skill} cooldown per rank.`, maxRank: 3, effect: { kind: "skill", skill: b, field: "cdPct", perRank: 0.08 }, icon: "⏱" },
      b === 0
        ? { name: `Efficient ${skill}`, desc: `−10% ${skill} mana cost per rank.`, maxRank: 3, effect: { kind: "skill", skill: b, field: "manaPct", perRank: 0.1 }, icon: "💧" }
        : b === 1
          ? { name: "Vitality", desc: "+5% max HP per rank.", maxRank: 3, effect: { kind: "pct", field: "hpPct", perRank: 0.05 }, icon: "💗" }
          : { name: "Ferocity", desc: "+4% attack per rank.", maxRank: 3, effect: { kind: "pct", field: "attackPct", perRank: 0.04 }, icon: "🔥" },
      { name: `Empowered ${skill}`, desc: `${skill}'s special effect is 20% stronger per rank.`, maxRank: 2, effect: { kind: "skill", skill: b, field: "effectPct", perRank: 0.2 }, icon: "⭐" },
      b === 1
        ? { name: ULTIMATES[cls].name, desc: `Unlock your 4th ability: ${ULTIMATES[cls].desc}`, maxRank: 1, effect: { kind: "unlock" }, icon: ULTIMATES[cls].icon }
        : b === 0
          ? { name: "Overpower", desc: "+8% attack.", maxRank: 1, effect: { kind: "pct", field: "attackPct", perRank: 0.08 }, icon: "👑" }
          : { name: "Juggernaut", desc: "+10% max HP.", maxRank: 1, effect: { kind: "pct", field: "hpPct", perRank: 0.1 }, icon: "🏰" },
    ];
    rows.forEach((r, row) => {
      const id = `${cls}-${b}-${row}`;
      nodes.push({ ...r, id, branch: b, row, reqLevel: ROW_LEVELS[row], requires: row > 0 ? `${cls}-${b}-${row - 1}` : null });
    });
  }
  return nodes;
}

export const TALENT_TREES: Record<ClassId, TalentNode[]> = {
  wizard: build("wizard"),
  rogue: build("rogue"),
  warrior: build("warrior"),
  shaman: build("shaman"),
  hunter: build("hunter"),
};

export type TalentRanks = Record<string, number>;

export function parseTalents(raw: unknown): TalentRanks {
  if (!raw || typeof raw !== "object") return {};
  const out: TalentRanks = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) if (typeof v === "number" && v > 0) out[k] = Math.floor(v);
  return out;
}

export function pointsTotal(level: number) {
  return Math.max(0, level - 1);
}
export function pointsSpent(ranks: TalentRanks) {
  return Object.values(ranks).reduce((a, b) => a + b, 0);
}

/** Why a point can't be spent on a node (null = allowed). */
export function canSpend(cls: ClassId, level: number, ranks: TalentRanks, nodeId: string): string | null {
  const node = TALENT_TREES[cls].find((n) => n.id === nodeId);
  if (!node) return "Unknown ability.";
  if (pointsSpent(ranks) >= pointsTotal(level)) return "No ability points left — level up to earn more.";
  if (level < node.reqLevel) return `Requires level ${node.reqLevel}.`;
  if ((ranks[nodeId] ?? 0) >= node.maxRank) return "Already maxed.";
  if (node.requires && !(ranks[node.requires] > 0)) return "Learn the ability above it first.";
  return null;
}

/** Stat bonuses from the tree, in the shape deriveStats() takes. */
export function talentBonuses(cls: ClassId, raw: unknown): Partial<BaseStats> & { hpPct?: number; attackPct?: number } {
  const ranks = parseTalents(raw);
  const out: Partial<BaseStats> & { hpPct?: number; attackPct?: number } = {};
  for (const n of TALENT_TREES[cls]) {
    const r = ranks[n.id] ?? 0;
    if (!r) continue;
    if (n.effect.kind === "stat") out[n.effect.stat] = (out[n.effect.stat] ?? 0) + n.effect.perRank * r;
    if (n.effect.kind === "pct") out[n.effect.field] = (out[n.effect.field] ?? 0) + n.effect.perRank * r;
  }
  return out;
}

/** Per-skill modifiers (index 0–2 = signature skills, 3 = ultimate) and whether the ultimate is unlocked. */
export function skillMods(cls: ClassId, raw: unknown): { mods: SkillMods[]; ultimate: boolean } {
  const ranks = parseTalents(raw);
  const mods: SkillMods[] = Array.from({ length: 4 }, () => ({ dmgPct: 0, cdPct: 0, manaPct: 0, effectPct: 0 }));
  let ultimate = false;
  for (const n of TALENT_TREES[cls]) {
    const r = ranks[n.id] ?? 0;
    if (!r) continue;
    if (n.effect.kind === "skill") mods[n.effect.skill][n.effect.field] += n.effect.perRank * r;
    if (n.effect.kind === "unlock") ultimate = true;
  }
  for (const m of mods) {
    m.cdPct = Math.min(0.6, m.cdPct);
    m.manaPct = Math.min(0.6, m.manaPct);
  }
  return { mods, ultimate };
}
