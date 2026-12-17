# Lasauge

Your own AI. You ask **Lasauge** a question; behind the scenes a team of AIs answers it, debates it, and Lasauge gives you the best answer in its own name, voice and rules.

**The team:** Claude, ChatGPT, Gemini, Grok, Mistral, DeepSeek and Llama (via Groq). Each one needs its own API key; a model without a key sits out.

**Raspberry Pi with your own logins:** host Lasauge on a Raspberry Pi and Claude and Gemini use your Claude and Google sign-ins (your Pro plans) instead of API keys. See [docs/raspberry-pi.md](docs/raspberry-pi.md).

**How an answer is made:**
1. **Web search** (optional): Claude, ChatGPT or Gemini searches the web, and the findings and links go to the whole team.
2. **Opening answers:** every model answers at the same time.
3. **Debate (0–3 rounds):** each model reads the others, points out mistakes, concedes and revises.
4. **Answer:** the writer model (Claude by default) writes the final answer as Lasauge, with sources. "Behind the scenes" shows every model's answers and who changed their mind.

**Settings page:** name, personality, your own rules (every model and the final answer follow them; empty means no extra rules), which models are on, model ids, who writes the answer, default debate rounds and web search. Saved in Postgres (`DATABASE_URL`).

**Lasauge edits itself from the chat:**
- *Settings:* "be funnier", "add a rule: no swearing", "turn off Grok". Applied at once, with an Undo button.
- *Art:* "give yourself a wizard hat", "redraw the team as pirates". Gemini redraws the characters (also from Settings → Art by Gemini).
- *Pictures:* "draw a castle on the moon". Gemini draws it in the chat.
- *Code:* "add a dark/light switch". Lasauge reads its own code on GitHub, writes the change and opens a pull request. Nothing changes until you merge it (needs `GITHUB_TOKEN` and `GITHUB_REPO`).

**Login:** the default password is `123`. Change it in **Settings → Password** (saved as a salted hash in the database; needs `DATABASE_URL`). Until you do, the app shows a reminder. A password set in the app beats `APP_PASSWORD`, which beats the default. Forgot it? Delete the row in the `trio_auth` table and the app falls back to `APP_PASSWORD`, or `123`. "Remember this device" keeps a device logged in for a year after its last visit; changing the password logs every other device out.

The look is original pixel art: Lasauge and each AI are pixel characters, and Lasauge types at a computer while it works.

## Setup

Set these in Vercel → Project Settings → Environment Variables (see `.env.example`):
`DATABASE_URL`, optionally `APP_PASSWORD`, optionally `GITHUB_TOKEN` + `GITHUB_REPO`, and any of `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`, `XAI_API_KEY`, `MISTRAL_API_KEY`, `DEEPSEEK_API_KEY`, `GROQ_API_KEY`.

Each question calls every model once per round, plus the web search and the final answer, so more models and rounds cost more.

## Develop

```bash
pnpm install
pnpm dev
```

Put `TRIO_MOCK=1` in `.env.local` for fake streamed answers without keys (ignored in production).

The previous project (the LASAUGE! game) is kept on the `claude/lasauge-game-final` branch.
