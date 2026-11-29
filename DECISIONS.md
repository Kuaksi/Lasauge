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
