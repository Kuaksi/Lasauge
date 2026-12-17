# Trio

Ask one question. **Claude, ChatGPT and Gemini** debate it, and a moderator writes the answer they land on.

1. **Opening answers:** all three answer on their own, at the same time.
2. **Rebuttals (0–3 rounds, you choose):** each one reads the others' answers, points out mistakes, concedes where it was wrong and revises.
3. **Verdict:** a moderator (Claude, or whichever model is available) writes the final answer, where they agreed, where they disagreed and who changed their mind.

Follow-up questions see the earlier verdicts. The app is locked behind one password.

## Setup

Copy `.env.example` to `.env.local` and fill it in (on Vercel: Project Settings → Environment Variables):

| Variable | What it is |
|---|---|
| `APP_PASSWORD` | The password that unlocks the app. Required. |
| `ANTHROPIC_API_KEY` | Claude, from console.anthropic.com |
| `OPENAI_API_KEY` | ChatGPT, from platform.openai.com |
| `GOOGLE_GENERATIVE_AI_API_KEY` | Gemini, from aistudio.google.com |
| `CLAUDE_MODEL`, `OPENAI_MODEL`, `GEMINI_MODEL` | Optional model overrides |

A model without a key sits the debate out. Each debate makes several calls per model, so a 1-rebuttal debate costs roughly 2 answers from each model plus the verdict.

## Develop

```bash
pnpm install
pnpm dev
```

`TRIO_MOCK=1` in `.env.local` gives fake streamed answers so you can work on the UI without keys (ignored in production).

The previous project (the LASAUGE! game) is kept on the `claude/lasauge-game-final` branch.
