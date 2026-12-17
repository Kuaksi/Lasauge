# Lasauge

Your own AI. You ask **Lasauge** a question; behind the scenes a team of AIs answers it, debates it, and Lasauge gives you the best answer in its own name, voice and rules.

**The team:** Claude, ChatGPT, Gemini, Grok, Mistral, DeepSeek and Llama (via Groq). Each one needs its own API key; a model without a key sits out.

**How an answer is made:**
1. **Web search** (optional): Claude, ChatGPT or Gemini searches the web, and the findings and links go to the whole team.
2. **Opening answers:** every model answers at the same time.
3. **Debate (0–3 rounds):** each model reads the others, points out mistakes, concedes and revises.
4. **Answer:** the writer model (Claude by default) writes the final answer as Lasauge, with sources. "Behind the scenes" shows every model's answers and who changed their mind.

**Settings page:** name, personality, your own rules (every model and the final answer follow them; empty means no extra rules), which models are on, model ids, who writes the answer, default debate rounds and web search. Saved in Postgres (`DATABASE_URL`).

The look is original pixel art: Lasauge and each AI are pixel characters, and Lasauge types at a computer while it works.

## Setup

Set these in Vercel → Project Settings → Environment Variables (see `.env.example`):
`APP_PASSWORD`, `DATABASE_URL`, and any of `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`, `XAI_API_KEY`, `MISTRAL_API_KEY`, `DEEPSEEK_API_KEY`, `GROQ_API_KEY`.

Each question calls every model once per round, plus the web search and the final answer, so more models and rounds cost more.

## Develop

```bash
pnpm install
pnpm dev
```

Put `TRIO_MOCK=1` in `.env.local` for fake streamed answers without keys (ignored in production).

The previous project (the LASAUGE! game) is kept on the `claude/lasauge-game-final` branch.
