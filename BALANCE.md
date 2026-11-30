# Balance

Tuned with `pnpm sim` (60 simulated days per class; see scripts/sim.ts). Enemy stats are derived from a
reference player (avg 200 trivia points/day) at the day each stage is expected (stage n ≈ day 1 + 1.4·(n−1),
about one 10-stage zone per two weeks), stored in `src/lib/combat/curve.json` by `pnpm sim --fit`.
Knobs in `src/lib/combat/stages.ts`: `hpK` (fight length in turns) and `atkK` (enemy hit size); every fight is a single boss (stages 1–9: elite bosses with ranks; stage 10: the zone's arch-boss).

## Current report (highest stage cleared)

```
CURVE = {"hpK":16,"atkK":0.26,"armorPerLevel":6,"levelPerStage":0.8}

avg  class     d7  d14  d28  d42  d60   (highest stage cleared; Lv at d60)
100  wizard      2    4    7   17   27   Lv 16
100  rogue       6    9   24   29   39   Lv 19
100  warrior     2    4    9   12   27   Lv 15
100  shaman      4    4   16   17   33   Lv 17
100  hunter      2    4    9   15   27   Lv 16
200  wizard      6    9   14   18   27   Lv 18
200  rogue      12   17   25   50   50   Lv 18
200  warrior     4    8   17   29   39   Lv 20
200  shaman      9   18   26   50   50   Lv 18
200  hunter      6    9   15   24   37   Lv 19
300  wizard      5   12   18   27   39   Lv 20
300  rogue       7   20   39   39   50   Lv 20
300  warrior     9   16   29   39   39   Lv 22
300  shaman      7   17   28   36   50   Lv 21
300  hunter      7    9   16   24   27   Lv 19

Target (avg 200): ~10 stages by day 14, ~20 by day 28. Got 12.2 and 19.4.
```

Reading it: at avg 200 a player clears ~1 zone every 2 weeks; at 300 they're roughly a zone ahead by day 60;
at 100 they're about a zone behind. Bosses are a short wall (a few days of gearing), not a hard stop.
Re-run `pnpm sim --fit` after changing gear budgets, XP or skills, then `pnpm sim` to check.

## Talent trees, pets and blessings (Dec 2026)

- Each class has a radial talent tree: 5 specializations × 16 nodes (80 nodes), 1 point per level from level 1.
  Spec abilities come at 2 and 5 points into a wedge; the capstone needs 8 points and level 10.
  Abilities are data in `src/lib/combat/abilities.ts`; heroes equip 4.
- Pets: each win has a `captureChance(stage)` chance to capture the monster (≈55% stage 1 → 6% stage 50, bosses half).
  Pet power by zone in `src/lib/game/pets.ts`; max 3 per fight (hunters 2 + wolf).
- Blessings: correct daily answers may grant a day-long +% damage / HP / rewards (`src/lib/game/blessings.ts`).
- `RAMP_PER_STAGE` (stages.ts) makes each stage ~1.2% tougher than the fitted curve, so the late game gets harder.
- Sim after this change (avg 200 pts/day): ~11.8 stages by day 14, ~21 by day 28.

## Class traits and ability effects

`src/lib/combat/traits.ts`: Warrior *Iron Skin* (−15% damage taken, +10% HP), Wizard *Elementalist* (spell
effects ×1.6), Hunter *Evasion* (12% dodge, arrows ignore 30% armor), Rogue *Shadow Reflexes* (15% dodge),
Shaman *Static Shock* (damaging spells 15% stun). Abilities can carry side-effects (`proc` ops: freeze, burn,
curse, blind, shock…). Every stun/freeze is resisted by higher-level enemies: `controlChance(level)` = 100% at
level 1, ~50% at 21, ~33% at 41, ×0.75 for arch-bosses. Sim after the change: 11.8 stages by day 14, 20 by day 28.
