# Question authoring guide (Lasauge daily trivia)

Lasauge is a daily trivia game for a group of friends. Each question is an open-ended prompt like
"Name a country in Europe". Every listed answer scores; **rarer answers score more**. Each answer has
a FIXED rarity tier chosen by you: how likely a typical adult is to think of it.

## Files

- Write `data/questions-src/<category-slug>.txt` (format below).
- `pnpm -s questions:build --category=<slug>` compiles it to `data/questions/<slug>.json`.
- `pnpm -s tsx scripts/questions-validate.ts --partial --category=<slug>` validates it (must show 0 errors for your file).

## Format

```
## geo-0001 | easy | Name a country in Europe
France | C
Germany | C
United Kingdom | UK; Britain; Great Britain; England | C
Czech Republic | Czechia | R
Liechtenstein | L
San Marino | M
```

- Header: `## <id> | <easy|medium|hard> | <prompt>`. Ids `<prefix>-0001` … `<prefix>-0040`, in order.
- Optional `notes:` line for scope rules (e.g. "As of 2025").
- Answer line: `Canonical | T` or `Canonical | alias1; alias2 | T`.
  T = tier letter: **C** common, **U** uncommon, **R** rare, **E** epic, **L** legendary, **M** mythic.
- Do not use `|` inside names or prompts. No answer or alias may repeat inside a question.

## Tier counts per question (enforced)

| Tier | Meaning | Count |
|---|---|---|
| C common | the first things most people say | 5–15 |
| U uncommon | well known, second thoughts | 4–20 |
| R rare | people know them but rarely say them | 3–40 |
| E epic | needs real knowledge (any other valid answer) | 2–120 |
| L legendary | very few people would think of it | 2–3 |
| M mythic | the 1–2 most obscure valid answers | 1–2 |

At least **20** answers per question (aim 25–40). The tiers must be realistic: Common = what most
people type first; Mythic = still correct and checkable, but almost nobody would say it.

## Rules

1. **Easy, fun prompts** that anyone can answer something to. Difficulty should mostly be `easy`
   (about 60%), some `medium`, few `hard`. No trick questions.
2. **Finite and verifiable.** Only include answers you are certain are correct. Lock time-sensitive
   sets ("as of 2025").
3. **Aliases** for common spellings, short names, surnames ("Einstein" for "Albert Einstein"),
   translations and abbreviations. The game also fixes small typos automatically.
4. Prompts ≤ 100 characters, start with "Name a…" / "Name an…" / "Name one…".
5. No near-duplicate prompts within or across categories.

## Completeness (important)

Players keep guessing until they hit a listed answer, so a VALID answer missing from the list feels
broken. For finite sets (countries of a continent, US states, planets, Beatles members…) list EVERY
valid answer. For huge sets (cities, animals, foods…) list every reasonably well-known answer
(aim 60–150). Extra answers beyond the obvious ones go in R or E; L stays 2–3 and M stays 1–2.
