# Hand-authored 32×32 hero layers

Hero = layered paper doll. Grid **32×32**, facing **RIGHT**, chibi (~2.3 heads: head ≈ 45% of height),
top-down 3/4 RPG view, feet on the bottom rows (y 29–31), ~2 px side margins. Rendered ×2 to 64×64 in game.
Same rules as monsters (README one folder up): no primitives/gradients/noise, 4-tone hue-shifted ramps,
colored "sel-out" outlines, light from the top-left, clean clusters, weapons held in hands.

## Files (all in this folder)
- `anchors.ts` — per pose (`idle`, `attack`, `cast`, `hurt`): `head` offset vs. idle, `frontHand`, `backHand` pixel coords.
- `body.ts` — `export const bodies: PosedLayer[]` (2 body types: lean, sturdy) — skin key colors, simple undershirt + shorts + bare feet/simple shoes so the hero is never naked.
- `faces.ts` — `export const faces: HeadLayer[]` (6: calm, grin, fierce, freckled, scarred, bearded); `rows` = eyes open, `rows2` = blink. Eye key color for irises, big expressive anime eyes with a white glint.
- `hair.ts` — `export const hair: HeadLayer[]` (10: short, spiky, long, ponytail, mohawk, bob, shaved, twin tails, messy, topknot); `rows` = BACK hair (drawn behind the body), `rows2` = FRONT hair/bangs (drawn over the face). Hair key colors.
- `gear-<family>.ts` (family = cloth | leather | plate) — `export const gear: { chest, pants, boots, gloves, belt, cape: PosedLayer; helmet: HeadLayer }` using tier keys 1–5 for tier-colored parts.
- `weapons.ts` — `export const weapons: Record<class, PosedLayer>`, `offhands: Record<class, PosedLayer>`, `amulet: PosedLayer`, classes wizard (staff+orb), rogue (dual daggers), warrior (longsword), shaman (totem mace), hunter (bow; arrow drawn in attack), off-hands: wizard tome, rogue buckler, warrior kite shield, shaman orb, hunter quiver.

Layer order (back→front): hair back → cape → body → face → hair front → pants → boots → chest → belt → gloves → helmet → off-hand → weapon → amulet.

Poses: `idle` (relaxed, weapon held), `attack` (strike/lunge), `cast` (arm raised forward casting), `hurt` (recoil back).
Head-only layers (face, hair, helmet) are drawn ONCE in the idle head position and shifted by `anchors[pose].head`.

Preview the whole doll: `pnpm tsx scripts/sprites/pixelart/hero/preview.ts <out.png> [cls] [family] [tier] [hair] [face]`.
