# Question authoring guide (Lasauge daily trivia)

Lasauge is a daily gamer trivia game. Each question is an open-ended prompt like
"Name a Pokémon that is Fire type". Any correct answer scores, but **rarer correct answers
score more** (rarity = share of players who gave that same answer). So every question needs a
spread of obvious answers *and* deep cuts.

## Files

- You write `data/questions-src/<category-slug>.txt` (compact format below).
- `pnpm -s questions:build --category=<slug>` compiles it to `data/questions/<slug>.json`.
- `pnpm -s tsx scripts/questions-validate.ts --partial --category=<slug>` validates it.

## Format

```
## rpg-0042 | medium | Name a summon from any mainline Final Fantasy game
notes: Mainline numbered titles I–XVI only
Ifrit | 18
Shiva | 17
Bahamut | 15
Knights of the Round | KotR | 1
Odin | 6
```

- Header: `## <id> | <easy|medium|hard> | <prompt>`. Ids are `<prefix>-0001` … `<prefix>-0100`, in order, never reused.
- Optional `notes:` line: scope rules for admins/players (what counts, date locks).
- Answer lines: `Canonical | weight` or `Canonical | alias1; alias2 | weight`.
  - **weight** = positive integer estimate of how many out of ~100 players would give this answer.
    The build normalizes weights to `seedPopularity` (sum = 1.0). The most obvious answer is usually
    10–25; mid answers 2–8; deep cuts 1. Weights drive cold-start scoring, so make them realistic.
  - Do not use the `|` character inside names or prompts.

## Rules for a good question

1. **Open-ended, finite, verifiable.** At least **15** valid answers; aim for **25–60** (more is fine for
   big sets like "Name a Pokémon…"). If a set is huge (every Steam game), it's too broad — narrow it.
2. **Spread:** a few obvious answers (Common) plus real deep cuts (Mythic).
3. **Lock time-sensitive sets**: "…released before 2025", "…as of the base game", "…in the original 1998 release".
4. **Only facts you are confident about.** If unsure whether an obscure item belongs, leave it out.
   A missing valid answer is far less bad than an invalid one (admins can approve missed answers later).
5. Prompts short: ideally ≤ 80 characters, hard max 100. Start most with "Name a/an …".
6. No questions about real people's private lives; nothing offensive. Questions naming real developers'
   public work (e.g. "Name a game directed by Hideo Kojima") are fine.
7. Difficulty mix per 100 questions: **30 easy / 45 medium / 25 hard**, spread through the file
   (not all easy first). "Easy" = most gamers can name several; "hard" = enthusiasts only, but there
   must still be at least 15 valid answers.
8. Stay inside your category's scope (see the brief you were given) and avoid prompts that obviously
   belong to another category. Every prompt in the pool must be unique; don't write two prompts that are
   near-rewordings of each other ("Name a Halo game" vs "Name a game in the Halo series").
9. Vary the question shapes: games in a series, characters, bosses, weapons, items, locations, levels/maps,
   abilities, classes, vehicles, songs/soundtracks, studios, platforms, years, modes, enemies, etc.

## Aliases

The matcher automatically ignores: case, accents (é→e), punctuation, spacing ("Pac-Man" = "pacman"),
a leading "The", `&` vs "and", and Roman vs Arabic numerals ("Final Fantasy 7" = "Final Fantasy VII").
It also forgives 1 typo for 5–8 letter answers and 2 typos for 9+ letters.
So **don't** add aliases that only differ in those ways.

**Do** add aliases players will really type: abbreviations ("FF7", "KotR", "BotW"), the subtitle alone
("Ocarina of Time" for "The Legend of Zelda: Ocarina of Time"), alternate/regional names ("Psyduck" no;
"Rockman" for "Mega Man" yes), common short forms ("Master Chief" ↔ "John-117").

An alias must **never** collide with another answer in the same question (the validator fails on this),
and beware aliases so generic they'd match something else a player might mean. If two different valid
answers could reasonably be typed the same way, keep only the canonical forms.

Roman numeral caveat: because "X" = 10, "Mega Man X" and "Mega Man 10" normalize the same. If both would be
answers to one question, the validator will flag it; restructure (e.g. leave one out, or narrow the prompt).

## Process

- Write in **batches of 50 questions** (create the file with 0001–0050, validate and fix, then append 0051–0100,
  validate and fix). Don't let quality drop toward the end.
- After both batches, re-read a random ~10% of your questions critically for factual accuracy and fix problems.
- Fix every validator **error** in your category. If an error is a near-duplicate with another category's
  question, change *your* prompt. If a JSON parse error comes from another category's file, it is being
  written concurrently — just re-run.
- Only edit your own category files.
