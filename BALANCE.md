# Balance

Tuned with `pnpm sim` (60 simulated days per class; see scripts/sim.ts). Enemy stats are derived from a
reference player (avg 200 trivia points/day) at the day each stage is expected (stage n ≈ day 1 + 1.4·(n−1),
about one 10-stage zone per two weeks), stored in `src/lib/combat/curve.json` by `pnpm sim --fit`.
Knobs in `src/lib/combat/stages.ts`: `hpK` (fight length) and `atkK` (enemy hit size); bosses use `bossScale`.

## Current report (highest stage cleared)

```
CURVE = {"hpK":16,"atkK":0.24,"armorPerLevel":6,"levelPerStage":0.8}

avg  class     d7  d14  d28  d42  d60   (highest stage cleared; Lv at d60)
100  wizard      4    4    9   17   26   Lv 15
100  rogue       4    6   14   27   37   Lv 17
100  warrior     4    6   16   26   34   Lv 17
100  shaman      3    5   16   16   27   Lv 15
100  hunter      4    5    9   17   26   Lv 15
200  wizard      6    9   17   26   39   Lv 18
200  rogue       8   16   26   37   39   Lv 20
200  warrior     8    9   26   29   39   Lv 20
200  shaman      5   14   26   26   37   Lv 19
200  hunter      6    9   17   34   39   Lv 19
300  wizard      9    9   26   34   39   Lv 20
300  rogue       8   16   17   26   50   Lv 19
300  warrior     9   17   29   39   50   Lv 20
300  shaman      8   17   26   37   50   Lv 21
300  hunter      8   17   26   37   39   Lv 20

Target (avg 200): ~10 stages by day 14, ~20 by day 28. Got 11.4 and 22.4.
```

Reading it: at avg 200 a player clears ~1 zone every 2 weeks; at 300 they're roughly a zone ahead by day 60;
at 100 they're about a zone behind. Bosses are a short wall (a few days of gearing), not a hard stop.
Re-run `pnpm sim --fit` after changing gear budgets, XP or skills, then `pnpm sim` to check.
