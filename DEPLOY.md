# Deploying Lasauge (Vercel + managed Postgres)

## 1. Database
Create a Postgres 16 database on **Neon** or **Supabase** (free tiers work). Copy its pooled connection
string (Neon: "Pooled connection"; Supabase: "Transaction pooler", port 6543).

## 2. Vercel project
1. Push the repo to GitHub and "Import Project" in Vercel (framework: Next.js; install: `pnpm install`).
2. Set environment variables (Production + Preview) — see `.env.example` for descriptions:

| Variable | Value |
|---|---|
| `DATABASE_URL` | the pooled Postgres URL |
| `BETTER_AUTH_SECRET` | `openssl rand -base64 32` |
| `BETTER_AUTH_URL`, `NEXT_PUBLIC_APP_URL` | `https://your-domain` |
| `DAILY_SEED_SECRET` | random string — **never change it after launch** (it fixes the question order) |
| `CRON_SECRET` | random string (Vercel sends it as a Bearer token to the cron route) |
| `MAIL_TRANSPORT` | `resend` (or `smtp`) |
| `RESEND_API_KEY` / `SMTP_URL` | your mail provider credentials |
| `MAIL_FROM` | e.g. `Lasauge <play@your-domain>` (domain verified with your mail provider) |
| `ADMIN_EMAILS` | comma-separated emails that get the admin role on sign-up |

3. Build command: `pnpm build` (runs `prisma generate` via postinstall).

## 3. Migrate and seed
From your machine with `DATABASE_URL` pointing at production (use the *direct*, non-pooled URL for migrations):
```bash
pnpm db:deploy
pnpm questions:validate
pnpm db:seed
```
Re-seeding is safe: questions/answers are upserted by id, learned priors and history are kept.

## 4. Cron
`vercel.json` schedules `/api/cron/rollover` at 04:00 and 05:00 UTC — one of them is midnight Eastern in
both EDT and EST; the job is idempotent (finalizes yesterday's scores, updates answer priors, pre-creates
today's question set). The daily set is also created lazily on the first request of the day.

## 5. After deploy
- Sign up with an `ADMIN_EMAILS` address, verify, and open `/admin` to see appeals and live distributions.
- Check `/api/cron/rollover` logs in Vercel after the first midnight.
- Review the question pool before launch (see DECISIONS.md → Question pool review).

## Local production check
```bash
docker compose up -d
pnpm db:deploy && pnpm db:seed
pnpm build && pnpm start
```
