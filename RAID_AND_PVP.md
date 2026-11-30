# Raids and PvP

## Phase 1 — Weekly Party Raid Boss

Every Monday at the daily reset (midnight America/New_York) a raid boss appears with **one shared HP bar** for
the whole group. Everyone chips away during the week; kill it before Sunday midnight and everyone who helped
gets loot. If it survives, it escapes with a taunt and nobody gets loot.

**All tunable numbers are in `src/lib/raid/config.ts`.**

### How you deal damage
- **Raid fights** — 3 per day (`RAID.fightsPerDay`). A raid fight is a normal turn-based battle in the
  existing arena, limited to 15 turns (`RAID.turnLimit`) or until you fall. The boss can't die in one fight;
  every point of damage you deal comes off the shared HP. The boss hits as hard as the next campaign stage you
  haven't cleared, so it's a real fight at every level.
- **Trivia strikes** — every correct *daily* answer hits the boss for a share of an average raid fight
  (`TRIVIA_STRIKE`): Common 8% … Mythic 110% (a "MYTHIC Rarity Strike" in the log).

### Phases (`RAID_PHASES`)
| Shared HP | Phase | Effect |
|---|---|---|
| 100–75% | 1 | — |
| 75–50% | 2 · Frenzy | boss attacks +15% |
| 50–25% | 3 · Enraged | boss hits +30%, heroes deal +30% crit damage |
| < 25% | 4 · Desperate | boss hits +50%, heroes deal +25% damage |

### Class support skills (`SUPPORT`) — help everyone for 2 hours
| Class | Skill | Effect |
|---|---|---|
| Warrior | Rallying Banner | raiders take 25% less damage |
| Shaman | Totem of Fury | raiders deal +15% damage |
| Hunter | Hunter's Mark | boss takes +10% damage from everything, trivia strikes included |
| Rogue | Expose Weakness | raiders get +10% crit chance |
| Wizard | Arcane Overload | raiders' skills recharge 20% faster |

Different classes stack; the same buff doesn't stack with itself. Each player can cast theirs once every 2 hours.

### Shared HP
Sized when the raid is created (first visit after Monday's reset) from the players active in the last 14 days:
each one's expected raid-fight damage is measured by auto-playing 3 fights with their real stats, then

`maxHp = Σ (expected fight damage) × (3 fights + 1.3 fights' worth of trivia) × 5.3 days × 85% participation`

`pnpm raid-sim` checks it (5 synthetic players, 40 weeks):
```
play 60% of days: kills on Sat/Sun or escapes (26/40 escaped)
play 80% of days: Fri 6 · Sat 29 · Sun 5
play 95% of days: Thu 1 · Fri 34 · Sat 5
```
So if most of us play daily, the boss dies Friday–Saturday.

### Loot (only if the boss dies)
- Everyone with ≥ 2% of the total damage, or ≥ 3 support casts, gets a gear drop. Tier by kill day:
  Mon–Wed: 40% Legendary / 60% Epic · Thu–Fri: Epic · Sat–Sun: Rare.
- The MVP (most damage) gets a second item, the "Raid MVP" title and a 👑 next to their name next week.
- Whoever lands the final blow gets the "Kill Shot" title; everyone sees the "RAID CLEARED!" screen the next
  time they open the raid.
- 10% chance per eligible player for the boss's exclusive title (e.g. "Chest Opener").
- **Special drop**: every eligible player rolls for a **Mythic item** or **the raid boss as a pet** (the strongest
  pets in the game). Chance = 5% + 35% × (your damage ÷ the top damage) — 40% for the top damage dealer.

### Server rules
- Damage is subtracted in one atomic SQL `UPDATE … GREATEST(hp − dmg, 0)` with a row lock; the kill is
  recorded only while `killedAt` is still null, so it (and the loot) is awarded exactly once even if two
  people finish at the same moment (covered by `tests/unit/raid.integration.test.ts`).
- Raid fights are verified like boss fights: the server stores the seed + phase + buffs when the fight starts,
  and replays the input log with the server's own copy of your stats.
- History of every week: `/raid/history`.

### Bosses (`RAID_BOSSES`, rotating weekly)
Lord Lagspike (Lag Breath charges), The Patch Note Lich (switching weakness), Mega Mimic (enrage),
The Final Respawn (roots).

## Phase 2 — 1v1 Arena (asynchronous duels)

The **Arena** tab lists every player with their hero portrait, class, level, both arena ratings, rank, your
head-to-head record and a **RIVAL** badge on the person you've fought most. Tap **Challenge**, pick a mode, and
they get a red badge on their Arena tab. Challenges expire after 24 hours (wagers are refunded).

**All tunable numbers are in `src/lib/arena/config.ts`** (+ the fitted `pvp-tuning.json`).

### Mode A — Hero Battle
- You fight the opponent's **ghost**: their real hero (gear, talents, ability loadout; captured pets stay home)
  played by an AI that heals when low, braces with a defensive skill when your capstone is ready, and otherwise
  uses its strongest abilities (`ghostChoice` in `src/lib/combat/pvp.ts`).
- Then they fight *your* ghost — after accepting, and they can **Watch** the replay of your attack once they've
  fought. Best of two; at 1–1 the faster win (fewer turns) takes it.
- Both fights are recorded as seed + inputs on a server snapshot of both heroes and replayed by the server.
- PvP scaling (`PVP`): damage ×0.6, HP ×3, healing ×0.7, crit chance capped at 35% and crit damage at 175%,
  ±25% damage rolls, 30-round limit (then most HP % left wins), Mortal Wounds for warriors (−15% healing),
  ability side-effects (freeze, burn…) at 60% of their PvE chance.
- **Fair Fight** toggle: both heroes at the higher of the two levels with the same standard Rare gear — only
  class, talents and abilities matter.

**Class balance** — `pnpm pvp-sim [--level=20] [--n=600]` plays every class against every class with equal
gear (random specs, each side moving first half the time). `pnpm pvp-sim --fit` re-fits the per-class damage
multipliers in `pvp-tuning.json`. Current worst matchup per level (600 duels each):

| Level | 8 | 12 | 20 | 30 | 45 |
|---|---|---|---|---|---|
| worst | 64/36 | 54/46 | 58/42 | 58/42 | 60/40 |

Levels 12–45 sit inside 40–60%. Below level 10 heroes only have 1–2 abilities and a few matchups still lean
(up to 64/36); Fair Fight pulls both heroes to the higher level, which is the recommended way for a new player
to duel a veteran.

### Mode B — Trivia Duel
- Both players get the same 5 questions (never today's daily set, never a question either player saw in the
  last 30 days), 20 seconds each, retries allowed until the timer runs out (like the daily quest).
- Each round: a correct answer beats a wrong one; between two correct answers the rarer one wins (higher tier,
  then fewer all-time picks); same rarity → faster wins. Best of 5; a tie goes to the faster total time.
- After both finish you see a round-by-round comparison of both answers.

### Ratings and rewards
- Elo (K = 32, start 1000) per mode; ranks 🥉 Bronze < 950 ≤ 🥈 Silver < 1100 ≤ 🥇 Gold < 1250 ≤ 💎 Diamond;
  👑 **Lasauge Champion** for #1 in each mode. Arena leaderboard on the Arena tab.
- Each win: +20 Essence; the first win of the day also opens a small loot chest (an item rolled at Rare odds).
- Optional **wager**: both stake the same Essence (up to 500); the winner takes the pot; draws, declines and
  expiries refund it.
- Head-to-head records ("Alex 7 – 4 Theo") and the Rival badge show on every profile page.

### Tests
- `tests/unit/arena.integration.test.ts` — full hero battle (Fair Fight, ghosts, replay verification, Elo,
  wager pot, rivalries), decline/expiry refunds, trivia duel resolution.
- `tests/e2e/raid-arena.spec.ts` — raid support skill + raid fight damage; two players play a Hero Battle and
  a Trivia Duel in the browser and the head-to-head appears on the profile.

## Phase 3 — Live play when you're online together (no realtime service)

Everything is turn-based, so live play works by **polling**: each screen asks the server for the current state
every second, and the server keeps one shared clock. There is **no extra service and no new environment
variable** — it uses the same database and the same server checks as the rest of the game. Moves show up within
about a second. Numbers: `src/lib/live/config.ts`.

- **Online dot** — the app checks in every 30 s (every 5 s on the Arena tab); anyone seen in the last 2 minutes
  gets a green dot.
- **⚡ Live Trivia Duel** — tap *Live duel* next to an online friend; they get a pop-up anywhere in the game.
  The same question appears on both screens at the same moment (3-second countdown), you see
  "Opponent answered!" when they lock in, both answers are revealed together after each round, best of 5,
  then *Rematch* (both press it). Counts toward the Trivia Duel rating, like async duels.
- **🔥 Live Raid Night** — open a lobby on the Raid tab; up to 8 friends join, the host starts. Everyone stands in
  a row against the weekly boss with their HP bars; each round everyone picks a move and the round resolves when
  all have (or after 30 s — anyone who hasn't picked is played by their **ghost**, the same AI as in the arena,
  until they come back). 15 rounds, damage floats above each hero, and the total hits the weekly shared HP with
  a **+25%** bonus. Uses one of your 3 daily raid fights.
- Every round is computed and verified on the server (seed + inputs replay), exactly like solo fights.

Tests: `tests/unit/live.integration.test.ts` (presence, a full synchronized live duel with timeouts and
rematch, a raid night with an AI takeover and the +25% damage), `tests/e2e/raid-arena.spec.ts` (two browsers
play a live duel).

### Why not a realtime service?
A websocket service (Ably, Pusher…) would make moves appear instantly instead of within ~1 s, but it needs an
account and keys, and nothing in a turn-based game needs faster than that. If you ever want it, the live
endpoints are already separate (`/api/arena/live/*`, `/api/raid/night/*`), so polling could be swapped for
push messages without changing the game logic.
