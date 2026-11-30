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
