# Hero paper doll — STYLE B (cute cozy chibi)

The player chose concept B (`../hero-concepts/sdv-b.ts` — LOOK at it first:
`pnpm -s tsx scripts/sprites/pixelart/preview.ts scripts/sprites/pixelart/hero-concepts/sdv-b.ts out.png`).
Original art in a cozy farm-sim spirit (Stardew-like feel), never copied sprites.

- Grid: **32×32**, drawn 1:1 into the 64×64 game frame at offset (16,30); feet on grid row 31.
- Hero ≈ 16 px wide × 24 px tall: BIG round head ≈ 14 px wide, tiny body, stubby limbs.
- Outline: soft dark brown `#4a2a26` (not black). Warm pastel palette, light from the top-left,
  2–3 tone shading, big shiny 2-px-tall eyes with a white highlight, rosy cheeks.
- Two views: SIDE (facing right; poses idle/attack/cast/hurt — battle) and FRONT (facing the viewer;
  one idle frame — hub, Hero, Bag). Anchors for both views live in `anchors.ts` / `front/anchors.ts`.
- The old dark-fantasy 48-px art is in `archive-dark/` for reference only — do not edit or reuse it.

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

## Detail grades (more rare = more detailed)

Every gear layer can be an array of 4 grades instead of one layer (`Graded<T>` in types.ts):

| index | tiers | look |
|---|---|---|
| 0 | common, uncommon | plain & practical: simple shapes, few colors, no ornaments, no glow (tier keys 1/2/3 only, little or no 4/5) |
| 1 | rare | same silhouette family but with trim, rivets/stitching, a buckle or small emblem (adds key 4) |
| 2 | epic | clearly fancier: layered pieces, engraved trim, a small glowing gem/rune (keys 4 + 5) |
| 3 | legendary, mythic | most elaborate: bigger silhouette features (spikes, wings, crests, flowing tatters, filigree), several gems/runes glowing (lots of 4 + 5) |

Each grade must look like a DIFFERENT item, not a recolor. Keep every grade inside the body's silhouette budget
(don't make sprites huge — legendary may add a few px of spikes/crests at most).

## Front view (`front/`)

Hub, Hero and Bag show the hero FACING THE VIEWER. Front layers are `FrontLayer` (one 48×48 idle frame; rows2 =
second row set). Skeleton + hand positions are documented in `front/anchors.ts`. Files mirror the side ones:
`front/body.ts` (bodies), `front/faces.ts` (rows = open, rows2 = blink), `front/hair.ts` (rows = back hair,
rows2 = front hair), `front/gear-<family>.ts` (`gear: Record<slot, Graded<FrontLayer>>`), `front/weapons.ts`
(`weapons`, `offhands`, `amulet`, each `Graded<FrontLayer>`).

## Helmets hide hair

The game skips the FRONT hair (hair rows2) whenever a helmet is worn, so helmets must fully cover the skull;
back hair (rows) is still drawn behind the body.

## Preview

`pnpm -s tsx scripts/sprites/pixelart/hero/preview.ts <out.png> <side|front> <cls> <family> <tiers> <hair> <face> [uniqueIds]`
— tiers may be a comma list, e.g. `common,rare,epic,legendary` renders all four grades side by side.
