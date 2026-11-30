/**
 * Answer normalization and matching.
 *
 * normalize(): the human-readable normalized form we store with each submission.
 * matchKey():  normalize() with spaces removed, used for exact + fuzzy comparison so
 *              "Pac Man", "Pac-Man" and "pacman" all compare equal.
 */

const ROMAN_RE = /^(x{0,3})(ix|iv|v?i{0,3})$/;
const ROMAN_VALUES: Record<string, number> = { i: 1, v: 5, x: 10 };

function romanToInt(token: string): number | null {
  if (!token || !ROMAN_RE.test(token)) return null;
  let total = 0;
  for (let i = 0; i < token.length; i++) {
    const cur = ROMAN_VALUES[token[i]];
    const next = ROMAN_VALUES[token[i + 1]] ?? 0;
    total += cur < next ? -cur : cur;
  }
  return total > 0 && total < 40 ? total : null;
}

export function normalize(input: string): string {
  let s = input.normalize("NFKD").replace(/\p{M}+/gu, "").toLowerCase();
  s = s.replace(/&/g, " and ");
  s = s.replace(/['’‘`´]/g, ""); // assassin's -> assassins
  s = s.replace(/[^\p{L}\p{N}]+/gu, " ");
  s = s.replace(/\s+/g, " ").trim();
  if (s.startsWith("the ") && s.length > 4) s = s.slice(4);
  const tokens = s.split(" ");
  const converted = tokens.map((t, i) => {
    // A lone "i" is only a numeral when it ends a multi-word title ("Final Fantasy I").
    if (t === "i" && !(i === tokens.length - 1 && i > 0)) return t;
    const n = romanToInt(t);
    return n === null ? t : String(n);
  });
  return converted.join(" ").trim();
}

export function matchKey(input: string): string {
  return normalize(input).replace(/ /g, "");
}

/**
 * Sound-alike spelling of a match key, so phonetic misspellings still count:
 * "filadelfia" ≈ "philadelphia", "bubblegum" ≈ "bublegum", "chiken" ≈ "chicken".
 */
export function soundKey(key: string): string {
  return key
    .replace(/ph/g, "f")
    .replace(/ck/g, "k")
    .replace(/qu/g, "kw")
    .replace(/c(?=[eiy])/g, "s")
    .replace(/c/g, "k")
    .replace(/z/g, "s")
    .replace(/y/g, "i")
    .replace(/(\p{L})\1+/gu, "$1");
}

/** Optimal-string-alignment Damerau-Levenshtein distance, with early exit above `max`. */
export function damerauLevenshtein(a: string, b: string, max = Infinity): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const n = a.length;
  const m = b.length;
  if (n === 0) return m;
  if (m === 0) return n;
  let prevPrev: number[] = new Array(m + 1).fill(0);
  let prev: number[] = Array.from({ length: m + 1 }, (_, j) => j);
  let cur: number[] = new Array(m + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    cur[0] = i;
    let rowMin = cur[0];
    for (let j = 1; j <= m; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        v = Math.min(v, prevPrev[j - 2] + 1);
      }
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    [prevPrev, prev, cur] = [prev, cur, prevPrev];
  }
  return prev[m];
}

/** Allowed typo distance for a valid answer key of the given length. */
export function fuzzyThreshold(keyLength: number): number {
  if (keyLength <= 3) return 0;
  if (keyLength <= 5) return 1;
  if (keyLength <= 9) return 2;
  return 3;
}

export interface MatchableAnswer {
  id: string;
  canonical: string;
  aliases: string[];
}

export type MatchResult =
  | { kind: "exact"; answerId: string }
  | { kind: "fuzzy"; answerId: string; distance: number }
  | { kind: "ambiguous"; answerIds: string[] }
  | { kind: "none" };

export interface PreparedAnswers {
  exact: Map<string, Set<string>>;
  keys: { key: string; sound: string; answerId: string }[];
}

export function prepareAnswers(answers: MatchableAnswer[]): PreparedAnswers {
  const exact = new Map<string, Set<string>>();
  const keys: { key: string; answerId: string }[] = [];
  for (const a of answers) {
    for (const text of [a.canonical, ...a.aliases]) {
      const key = matchKey(text);
      if (!key) continue;
      if (!exact.has(key)) exact.set(key, new Set());
      exact.get(key)!.add(a.id);
      keys.push({ key, sound: soundKey(key), answerId: a.id });
    }
  }
  return { exact, keys };
}

export function matchAnswer(raw: string, answers: MatchableAnswer[] | PreparedAnswers): MatchResult {
  const prepared = Array.isArray(answers) ? prepareAnswers(answers) : answers;
  const key = matchKey(raw);
  if (!key) return { kind: "none" };

  const exactHits = prepared.exact.get(key);
  if (exactHits && exactHits.size === 1) return { kind: "exact", answerId: [...exactHits][0] };
  if (exactHits && exactHits.size > 1) return { kind: "ambiguous", answerIds: [...exactHits] };

  const best = new Map<string, number>();
  const sound = soundKey(key);
  for (const { key: candidate, sound: candidateSound, answerId } of prepared.keys) {
    const limit = fuzzyThreshold(candidate.length);
    // sound-alike spellings count even for short answers ("tyger" → "tiger")
    const ds = candidateSound.length >= 3 ? damerauLevenshtein(sound, candidateSound, Math.max(limit, 0)) : Infinity;
    if (limit === 0 && ds !== 0) continue;
    const d = Math.min(limit === 0 ? Infinity : damerauLevenshtein(key, candidate, limit), ds);
    if (d <= limit) {
      const prev = best.get(answerId);
      if (prev === undefined || d < prev) best.set(answerId, d);
    }
  }
  if (best.size === 0) return { kind: "none" };
  // Several answers are close: take the single closest one; a tie is ambiguous.
  const min = Math.min(...best.values());
  const closest = [...best.entries()].filter(([, d]) => d === min);
  if (closest.length > 1) return { kind: "ambiguous", answerIds: closest.map(([id]) => id) };
  const [[answerId, distance]] = closest;
  return { kind: "fuzzy", answerId, distance };
}
