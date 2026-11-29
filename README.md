# Lasauge — Daily Gamer Trivia RPG

Every day at 00:00 Eastern, every player gets the same 5 open-ended gamer trivia questions. Any correct
answer scores, but the **rarer** your correct answer is among all players, the more points — and the better
the gear that drops for that question's slot. Gear powers your hero through a 2D pixel-art boss campaign.

## Quick start

```bash
cp .env.example .env
docker compose up -d
pnpm install
pnpm db:deploy && pnpm db:seed
pnpm dev
```

Open http://localhost:3000.

## Scripts

| Script | What it does |
|---|---|
| `pnpm dev` | Next.js dev server |
| `pnpm ci` | lint + typecheck + unit tests + strict question validation |
| `pnpm test` / `pnpm test:e2e` | Vitest unit tests / Playwright end-to-end |
| `pnpm questions:build` | Compile `data/questions-src/*.txt` → `data/questions/*.json` |
| `pnpm questions:validate` | Validate the pool (fails on any rule violation) |
| `pnpm questions:report` | Counts per category/difficulty, answers, thinnest questions |
| `pnpm db:seed` | Upsert questions/answers into Postgres (safe to re-run) |
| `pnpm sprites` | Regenerate the placeholder pixel art in `public/sprites` |
| `pnpm sim` | Balance simulation of 60 days of play |

See `DECISIONS.md`, `ASSETS.md` and `DEPLOY.md`.
