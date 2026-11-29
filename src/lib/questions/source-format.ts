/**
 * Parser for the compact authoring format in data/questions-src/<slug>.txt.
 * It compiles to the canonical JSON format in data/questions/<slug>.json.
 *
 *   ## rpg-0042 | medium | Name a summon from any mainline Final Fantasy game
 *   notes: Mainline numbered titles I–XVI only
 *   Ifrit | 18
 *   Knights of the Round | KotR; Knights of Round | 1
 *
 * Answer lines: `Canonical | weight` or `Canonical | alias1; alias2 | weight`.
 * Weights are positive relative popularity numbers; they are normalized to sum to 1.0.
 * Lines starting with `#` (but not `##`) are comments. Blank lines are ignored.
 */
import type { QuestionData } from "./schema";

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
      const [id, difficulty, prompt] = parts;
      current = { id, category, difficulty: difficulty as QuestionData["difficulty"], prompt, answers: [], weights: [] };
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
    const weight = Number(parts[parts.length - 1]);
    if (!Number.isFinite(weight) || weight <= 0) {
      errors.push({ line: lineNo, message: `Bad weight in: ${line}` });
      return;
    }
    const aliases = parts.length === 3 ? parts[1].split(";").map((a) => a.trim()).filter(Boolean) : [];
    current.answers.push({ canonical: parts[0], aliases, seedPopularity: 0 });
    current.weights.push(weight);
  });
  flush();
  return { questions, errors };
}
