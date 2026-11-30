# Decisions log

Choices made while building Lasauge (working title in the spec: "RARE DROP"), with the reason for each.
Newest entries are added at the bottom of each section.

## Naming
- The game is called **Lasauge** everywhere (the spec allowed renaming "RARE DROP").

## Stack & versions (checked against npm on 2026-11-29)
- **Next.js 16.4 (App Router) + React 19.3 + TypeScript 5.9 strict.** TypeScript 7 (the native Go
  compiler) is the npm `latest`, but Next's type-check integration targets the TS 5 API, so we pin 5.9.
- **Cache Components / Partial Prefetching are turned off** (`create-next-app` enables them). Nearly every
  screen is per-player and request-time; with Cache Components every cookie read must sit behind Suspense
  and is validated at build. Game screens are client components talking to JSON route handlers, so the
  classic dynamic model is simpler and cheaper to reason about.
- **Prisma 7.10** (latest stable; npm `latest` is an 8.0 RC) with the new `prisma-client` generator and the
  `@prisma/adapter-pg` driver adapter. Client is generated to `src/generated/prisma` (git-ignored,
  regenerated on `postinstall`).
- **Auth: Better Auth 1.7** over Auth.js. Reasons: first-class email+password with email verification,
  password reset, change-email and delete-account flows built in; pluggable password hashing (we use
  **argon2id** via `@node-rs/argon2`); Prisma adapter; httpOnly/secure/sameSite cookies by default. Auth.js
  discourages credentials auth and would need most of that hand-built.
  - Better Auth stores the password hash on the `account` row (`providerId = "credential"`), not on `user`.
- **Phaser 3.90** (latest 3.x) for the battle scene. Phaser 4 is out, but the spec asks for Phaser 3 and the
  battle scene only uses stable 3.x APIs. The character paper doll is plain Canvas 2D (lighter than booting
  Phaser on every screen; the spec allows "Phaser or canvas").
- **Zod 4** for all API input validation. **Vitest 5** + **Playwright 1.65**.
- **Tailwind 4** (CSS-first `@theme` config) for the shell UI.

## Local environment
- `docker-compose.yml` provides Postgres 16 (plus a `lasauge_test` DB for e2e). The build sandbox had no
  Docker daemon, so development used a local Postgres 16 with the same credentials.

## Art, sound and fonts
- The sandbox could not reach Kenney.nl or OpenGameArt (blocked by the network policy), so **all art is
  generated in code** (`scripts/sprites/*` → `public/sprites/*.png` via `pngjs`) with one consistent
  palette. Sheets follow a documented frame layout so final art can be dropped in without code changes
  (see ASSETS.md).
- Fonts: **Pixelify Sans** (headings/numbers) and **Atkinson Hyperlegible** (question text/body), both OFL,
  loaded with `next/font/google` (self-hosted at build time).
- 9-slice frames use CSS `border-image` on generated 24×24 PNGs (8px slices, scaled ×3).

## Question pool
- Questions are authored in a compact text format (`data/questions-src/*.txt`) and compiled to the JSON
  format from the spec (`data/questions/*.json`) by `pnpm questions:build`. Authors give integer popularity
  weights; the build normalizes them into `seedPopularity` (always sums to 1.0). This cut the size of the
  hand-written source by ~3× and removed a whole class of "doesn't sum to 1" errors.
- The pool was written in parallel (2 categories per writer, batches of 50 with validation after each).
- **You should review the pool before launch** — see "Question pool review" below.

## Gameplay changes requested during the build
- **11 gear slots** (requested): Weapon, Off-hand, Helmet, Chest, Pants, Gloves, Boots, Belt, Cape, Amulet,
  Ring. The daily trivia still drops the spec's 5 core slots (Weapon/Helmet/Chest/Pants/Amulet); the other 6
  unlock with level (Gloves 3, Boots 5, Belt 8, Off-hand 10, Ring 12, Cape 15) and drop from battles/bosses.
  The warrior's shield moved from the weapon to the Off-hand slot.
- **Gear tier is a roll, weighted by answer rarity** (requested). Answer rarity still sets the points
  (spec table unchanged); the dropped item's tier is rolled from `DROP_TABLE` in `src/lib/game/config.ts`.
  Mythic gear is deliberately super rare: 0% from Common–Rare answers, 0.5% Epic, 3% Legendary, 5% Mythic.
- **Ability tree + MP** (requested): 1 ability point per level, spent in a per-class tree; skills cost MP.
- **Platforms:** web only — mobile and desktop browsers (installable via the web app manifest). The
  "PlayStation" and "Xbox & PC" names are trivia question categories, not target platforms.

## Daily run
- Questions are served one at a time; the next question's 20 s timer starts only when the player taps
  "Next question" (`POST /api/daily/next`), so the reveal animation never eats into the timer.
- A full bag never destroys loot: drops always land in the bag; the UI asks you to salvage when over 30.
- **Chibi art style** (requested, reference: collection/costume screens of chibi mobile MMOs): heroes are
  ~2.3 heads tall on 64×64 frames with big anime eyes, blush and two-part hair (back + bangs).
- **Item names come from the design sheet** "Weapons & Gear Names" (1,837 names, 11 slots × 6 rarities),
  imported to `data/gear-names.json`. Sheet slots map Hat→helmet, Shoes→boots, Shield→off-hand,
  Weapons→weapon; the rest map by name. Stats and class base types are still generated.
- **Mythic / Legendary auras**: the paper doll traces the hero's silhouette into an animated glow (gold for
  Legendary, flowing rainbow flames for Mythic) with rising sparks, plus a rune circle at 3+ Mythics.
- **Battle view is top-down 3/4 orthographic** (requested), not side view: a tile courtyard per zone,
  Y-sorted sprites, giant bosses (128 px ×1.6), additive-blend VFX, a translucent D-pad (movement dodges
  telegraphed ground AoE circles) and round skill buttons. Movement is part of the deterministic input log.
- **The crowd are asynchronous "echoes"** of other real players' heroes (their actual look and gear).
  They're cosmetic: they don't change the fight, so server verification stays exact. Live real-time co-op
  would need a persistent WebSocket game server, which doesn't fit Vercel serverless; it's a candidate for a
  later version (e.g. a realtime service such as Ably/Pusher or a small dedicated server).
- **Stamina is charged when a battle starts** (1 attempt); a verified loss refunds half. Abandoning a fight
  costs the full attempt, which stops "restart until lucky" abuse.

## Question pool review (please do this before launch)
- All 2,000 questions are written and pass strict validation (`pnpm questions:validate`). Each writer re-checked ~10% of its questions and listed the ones it was least sure about in its
  hand-off; the riskiest are date-locked live-service rosters (Fortnite, Helldivers 2, gacha games), very
  long-tail lists, and "fuzzy" trait prompts. Use `/admin` → Questions to fix answers, and the Pending
  appeals list after launch to approve valid answers players type that we missed (re-scored retroactively).

## Quality checks
- Lighthouse (mobile, authenticated hub, production build): Performance 95, Accessibility 96 → contrast fix
  applied, Best Practices 100.

## Combat redesign (requested)
- **Every fight is a boss fight.** 5 zones × 10 stages: stages 1–9 are elite bosses (the zone's creatures
  as giants, returning as Elder/Ancient ranks), stage 10 is the zone's arch-boss with its signature
  mechanic and guaranteed first-clear drop.
- **Classic turn-based combat** replaced the real-time/D-pad prototype: each round the hero picks Attack,
  a skill (cooldowns in turns, MP cost), Defend or Potion; the pet acts; then the boss acts. Bosses
  telegraph charged attacks one turn ahead (breath, slam, roots) — Defend cuts them by 75%, and each class
  has a counter skill (interrupt, dodge, shield, pet taunt). Haste can grant an extra attack.
- The input log is now just the ordered list of actions; the server replays it (seed + server stats).
  A log that stops before the fight ends counts as a loss.
- Re-tuned with `pnpm sim --fit` (`hpK` 16, `atkK` 0.26); see BALANCE.md.
- **Pets unlock through the daily questions** (requested): every correct daily answer rolls for an egg
  (0% Common → 35% Mythic answers); the pet's rarity is rolled from `PET_DROP` (Mythic pets ≤5% even from a
  Mythic answer). 7-day streak milestones also hatch an egg. 12 pets, 2 per rarity, using the hand-drawn
  monster art as baby companions; duplicates convert to Essence. The active pet attacks every turn for any
  class (Hunters' class pet still scales with Pack Bond) and grants +HP% and +crit by rarity.
- **Hero art style: C, dark fantasy** (player's pick from 5 concepts in `scripts/sprites/pixelart/hero-concepts/`): 48×48 hand-authored layers, ~3-head proportions, drawn 1:1 inside the 64×64 game frame.
