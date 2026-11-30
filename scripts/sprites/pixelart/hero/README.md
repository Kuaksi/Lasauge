# Hand-authored 48×48 hero layers — DARK FANTASY style

Hero = layered paper doll. Grid **48×48**, facing **RIGHT**, top-down 3/4 RPG view, drawn 1:1 inside the
game's 64×64 frame. **Style reference: `../hero-concepts/c-dark-fantasy.ts` (the player picked it)** — study it
and render it with `pnpm tsx scripts/sprites/pixelart/preview.ts scripts/sprites/pixelart/hero-concepts/c-dark-fantasy.ts out.png`.
Heroic dark fantasy: ~3-head proportions (taller, NOT chibi), sharp angular silhouettes, high contrast, moody
desaturated base colors with saturated accents (glowing eyes/runes with white-hot cores), crisp metallic
specular clusters, cloth fold clusters, jagged hems. Feet on rows 45–47, ~3 px side margins, rows 0–3 free
for tall helmets/hair.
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

Preview the whole doll (renders all layers that exist): `pnpm tsx scripts/sprites/pixelart/hero/preview.ts <out.png> [cls] [family] [tier] [hair] [face]`.
