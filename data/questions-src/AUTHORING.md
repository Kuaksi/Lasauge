# Question authoring guide: school questions, grades 1–10

Lasauge's daily quest is school trivia. Every question is something a student from **1st to 10th grade**
learns in school, asked as an open prompt with **many right answers** ("Name a farm animal",
"Name a prime number under 50"). Any listed answer is correct; **rarer correct answers score more**.
Each answer gets a FIXED rarity tier: how likely a typical player is to think of it first.

Players are teens and adults playing for fun, so questions should feel easy and friendly, never
like a test. A 1st-grade question is something a 6-year-old could answer; a 10th-grade question is
something you'd learn in high school (but still has many answers).

## Files

- One file per subject: `data/questions-src/<slug>.txt`.
- `pnpm -s questions:build --category=<slug>` compiles it to `data/questions/<slug>.json`.
- `pnpm -s tsx scripts/questions-validate.ts --partial --category=<slug>` validates it. It must show 0 errors.

| slug | id prefix | subject | what goes in it |
|---|---|---|---|
| math | math | Math | numbers, shapes, units, operations, fractions, geometry, algebra words |
| language | lang | Reading & Writing | words, rhymes, letters, parts of speech, punctuation, books, fairy tales, authors, poems, literary terms |
| science | lab | Science | the body, space, weather, matter, energy, forces, simple machines, rocks, elements, cells |
| animals-plants | zoo | Animals & Plants | animals, habitats, life cycles, plants, trees, flowers, food chains, classification |
| geography | map | Geography | continents, oceans, countries, capitals, states, rivers, mountains, landforms, maps |
| history | past | History & Social Studies | community helpers, holidays, presidents, explorers, ancient civilizations, wars, inventions, government |
| arts | arts | Art & Music | colors, instruments, painters, composers, art supplies, dance, music words |
| health | gym | Health & PE | sports, exercises, healthy foods, food groups, body care, safety, playground games |

## Format

```
## zoo-0001 | g1 | Name a farm animal
Cow | Cows | C
Pig | Pigs | C
Chicken | Chickens; hen; rooster | C
Llama | Llamas | R
Alpaca | Alpacas | L
Guinea fowl | M
```

- Header: `## <id> | g<grade> | <prompt>`. Grade is `g1` … `g10`. Ids `<prefix>-0001` … `<prefix>-0040`, in order.
- **4 questions per grade**: ids 0001–0004 are grade 1, 0005–0008 grade 2, … 0037–0040 grade 10.
- Optional `notes:` line after the header for scope rules (for example "Whole numbers only").
- Answer line: `Canonical | T` or `Canonical | alias1; alias2 | T`.
  T = tier letter: **C** common, **U** uncommon, **R** rare, **E** epic, **L** legendary, **M** mythic.
- Do not use `|` inside answers or prompts. No answer or alias may repeat inside a question
  (the checker ignores case, accents, spaces and punctuation when comparing).

## Tiers (how likely someone is to say it)

| Tier | Meaning | Usual count |
|---|---|---|
| C common | the first things most people say | 3–10 |
| U uncommon | well known, second thoughts | 3–15 |
| R rare | people know them but rarely say them | 3–40 |
| E epic | needs real knowledge | any |
| L legendary | very few people would think of it | 1–3 |
| M mythic | the 1–2 most obscure correct answers | 1–2 |

Allowed ranges (enforced): C 1–15, U 1–25, R 1–80, E 0–600, L 0–3, M 0–2, and at least one L or M.

## How many answers

- **Aim for 25–60 answers** per question. Big open sets (animals, foods, words, countries,
  numbers in a range) should list every reasonably well-known answer.
- **Small complete sets are OK but rare** (at most 3 per subject): the 5 oceans, the 7 continents,
  the 8 planets, the 4 seasons. List all of them. Minimum 5 answers per question.
- **Completeness matters**: players keep guessing until they hit a listed answer, so a correct answer
  that's missing feels broken. Think hard about every answer a student might type.

## Rules

1. **School level and simple.** Short, clear prompts (≤ 100 characters) starting with "Name a…",
   "Name an…" or "Name one…". No trick questions, no pop culture, brands, video games or celebrities
   (except famous historical people, authors, artists and scientists taught in school).
2. **Many answers.** Never a question with one answer ("What is 2+2?" is NOT allowed).
   Math works with sets: "Name an even number between 1 and 30", "Name a shape with straight sides",
   "Name a multiple of 9 under 100", "Name a prime number under 100".
3. **Certain and checkable.** Only include answers you are sure are correct. Lock time-sensitive
   sets in a note ("As of 2025").
4. **Aliases** for plurals, spellings (colour/color), short names, surnames ("Lincoln" for
   "Abraham Lincoln"), symbols ("O" for Oxygen), and digits vs words for numbers ("12; twelve").
   The game also fixes small typos by itself.
5. **No near-duplicate prompts** inside your file or across subjects (do not reuse another subject's
   topic: animals go in animals-plants, sports in health, instruments in arts, the human body in science).
6. **Grade fits.** Grade 1–3: everyday things a young kid knows (colors, shapes, farm animals, fruits).
   Grade 4–6: classroom topics (states, planets, fractions, parts of a plant, explorers).
   Grade 7–10: middle and high school (elements, cell parts, Shakespeare plays, world wars, algebra words,
   literary devices, capitals) — still with many answers.
