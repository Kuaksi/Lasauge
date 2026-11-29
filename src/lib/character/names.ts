import { DataSet, RegExpMatcher, englishDataset, englishRecommendedTransformers, pattern } from "obscenity";

export const NAME_MIN = 3;
export const NAME_MAX = 16;
const NAME_RE = /^[A-Za-z0-9 _-]+$/;

const dataset = new DataSet<{ originalWord: string }>()
  .addAll(englishDataset)
  .addPhrase((p) => p.setMetadata({ originalWord: "nazi" }).addPattern(pattern`nazi`))
  .addPhrase((p) => p.setMetadata({ originalWord: "hitler" }).addPattern(pattern`hitler`));
const matcher = new RegExpMatcher({ ...dataset.build(), ...englishRecommendedTransformers });

const RESERVED = new Set(["admin", "administrator", "moderator", "mod", "lasauge", "system", "support", "staff", "null", "undefined"]);

export function cleanName(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

export function nameKey(name: string): string {
  return cleanName(name).toLowerCase();
}

/** Returns an error message, or null when the name is acceptable (uniqueness checked separately). */
export function validateName(raw: string): string | null {
  const name = cleanName(raw);
  if (name.length < NAME_MIN) return `At least ${NAME_MIN} characters.`;
  if (name.length > NAME_MAX) return `At most ${NAME_MAX} characters.`;
  if (!NAME_RE.test(name)) return "Letters, numbers, spaces, - and _ only.";
  if (!/[A-Za-z]/.test(name)) return "Include at least one letter.";
  if (RESERVED.has(name.toLowerCase())) return "That name is reserved.";
  if (matcher.hasMatch(name) || matcher.hasMatch(name.replace(/[\s_-]+/g, ""))) return "Please choose a friendlier name.";
  return null;
}

const PREFIXES = ["Pixel", "Crit", "Glitch", "Rune", "Shadow", "Ember", "Frost", "Storm", "Loot", "Mana", "Iron", "Void", "Star", "Moon", "Ash", "Hex", "Lag", "Byte", "Combo", "Dread"];
const SUFFIXES = ["bane", "lord", "fang", "blade", "walker", "born", "heart", "caster", "hunter", "forge", "whisper", "strike", "drop", "spark", "mancer", "shot", "guard", "claw"];
const TITLES = ["Sir", "Lady", "Captain", "Doc", "Baron", "Dame", "Lord", "Elder", "Chief", "Rogue"];
const SHORT = ["Vex", "Kai", "Nyx", "Rook", "Zed", "Lyra", "Juno", "Orin", "Pip", "Mira", "Rex", "Tova", "Bram", "Isk", "Quill", "Sable"];

export function suggestName(rand: () => number = Math.random): string {
  for (let i = 0; i < 20; i++) {
    const n = rawSuggestion(rand);
    if (!validateName(n)) return n;
  }
  return "Pixelbane";
}

function rawSuggestion(rand: () => number): string {
  const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)];
  const r = rand();
  let name: string;
  if (r < 0.45) name = pick(PREFIXES) + pick(SUFFIXES);
  else if (r < 0.7) name = `${pick(PREFIXES)}${pick(["Lord", "Queen", "King", "Mage", "Knight"])} ${pick(SHORT)}`;
  else if (r < 0.88) name = `${pick(TITLES)} ${pick(SHORT)}${pick(["", "", "_" + Math.floor(rand() * 99)])}`;
  else name = `${pick(SHORT)}${pick(SUFFIXES)}${Math.floor(rand() * 90 + 10)}`;
  return name.slice(0, NAME_MAX).trim();
}
