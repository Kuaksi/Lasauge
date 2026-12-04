/**
 * Parser for the compact authoring format in data/questions-src/<slug>.txt.
 * It compiles to the canonical JSON format in data/questions/<slug>.json.
 *
 *   ## rpg-0042 | medium | Name a summon from any mainline Final Fantasy game
 *   notes: Mainline numbered titles I–XVI only
 *   Ifrit | 18
 *   Knights of the Round | KotR; Knights of Round | 1
 *
 * Answer lines: `Canonical | T` or `Canonical | alias1; alias2 | T`, where T is the answer's fixed
 * rarity tier letter (C U R E L M). A positive number instead of a letter is a legacy popularity weight.
 * Lines starting with `#` (but not `##`) are comments. Blank lines are ignored.
 */
import { TIER_LETTERS, type QuestionData } from "./schema";
import { difficultyForGrade } from "./categories";

/** Relative popularity used for a tier letter (only for ordering / legacy stats). */
const TIER_WEIGHT: Record<string, number> = { C: 30, U: 12, R: 6, E: 3, L: 1.5, M: 0.5 };

export interface ParseError {
  line: number;
  message: string;
}

export function parseQuestionSource(text: string, category: string): { questions: QuestionData[]; errors: ParseError[] } {
  const questions: QuestionData[] = [];
  const errors: ParseError[] = [];
  let current: (QuestionData & { weights: number[] }) | null = null;

  const flush = () => {
    if (!current) return;
    const total = current.weights.reduce((a, b) => a + b, 0);
    current.answers = current.answers.map((a, i) => ({
      ...a,
      seedPopularity: total > 0 ? Math.round((current!.weights[i] / total) * 10000) / 10000 : 0,
    }));
    const { weights: _w, ...q } = current;
    void _w;
    questions.push(q);
    current = null;
  };

  const lines = text.split(/\r?\n/);
  lines.forEach((rawLine, idx) => {
    const lineNo = idx + 1;
    const line = rawLine.trim();
    if (!line) return;
    if (line.startsWith("##")) {
      flush();
      const parts = line.slice(2).split("|").map((p) => p.trim());
      if (parts.length !== 3) {
        errors.push({ line: lineNo, message: `Header must be "## id | difficulty | prompt", got: ${line}` });
        return;
      }
      const [id, level, prompt] = parts;
      // "g1"…"g10" = school grade (difficulty follows from it); or a plain easy/medium/hard
      const g = /^g(?:rade)?\s*(\d+)$/i.exec(level);
      const grade = g ? Number(g[1]) : undefined;
      const difficulty = grade ? difficultyForGrade(grade) : (level as QuestionData["difficulty"]);
      current = { id, category, difficulty, ...(grade ? { grade } : {}), prompt, answers: [], weights: [] };
      return;
    }
    if (line.startsWith("#")) return;
    if (!current) {
      errors.push({ line: lineNo, message: "Answer line before any question header" });
      return;
    }
    if (/^notes\s*:/i.test(line)) {
      current.notes = line.replace(/^notes\s*:/i, "").trim();
      return;
    }
    const parts = line.split("|").map((p) => p.trim());
    if (parts.length < 2 || parts.length > 3) {
      errors.push({ line: lineNo, message: `Answer must be "Canonical | weight" or "Canonical | aliases | weight": ${line}` });
      return;
    }
    const last = parts[parts.length - 1];
    const letter = last.toUpperCase();
    const tier = TIER_LETTERS[letter];
    const weight = tier ? TIER_WEIGHT[letter] : Number(last);
    if (!Number.isFinite(weight) || weight <= 0) {
      errors.push({ line: lineNo, message: `Bad weight in: ${line}` });
      return;
    }
    const aliases = parts.length === 3 ? parts[1].split(";").map((a) => a.trim()).filter(Boolean) : [];
    current.answers.push({ canonical: parts[0], aliases, seedPopularity: 0, ...(tier ? { tier } : {}) });
    current.weights.push(weight);
  });
  flush();
  return { questions, errors };
}
