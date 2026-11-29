# Hand-authored pixel art (monsters & bosses)

One file per entity in `scripts/sprites/pixelart/monsters/<id>.ts`, exporting `sprite: MatrixSprite` (see `types.ts`).
`pnpm sprites` renders each into `public/sprites/monsters/<id>.png` (4 frames: idle, idle2, attack, hurt).
Preview while drawing: `pnpm tsx scripts/sprites/pixelart/preview.ts <id> /path/out.png` (validates first).

## Hard rules
- **No geometric primitives, gradients or random noise.** Every pixel is authored in the matrix.
- Grid: **32×32** for regular monsters, **96×96** for bosses. Leave 1–2 px transparent margin; feet/base on the
  bottom 1–3 rows (the game draws the oval drop shadow under them). Facing **left**, top-down 3/4 RPG view.
- **4-tone hue-shifted ramps per material**: outline (dark, hue-shifted — not pure black everywhere; use
  colored "sel-out" outlines), shadow, base, highlight. Shadows shift toward blue/purple, highlights toward
  yellow/warm. Light comes from the **top-left**: highlights in clean clusters top-left, shadows bottom-right.
- Outer silhouette: 1-px dark outline all around. Interior parts separated by darker inner lines.
- Glows (eyes, fire, runes, magic): white-hot 1-px core + saturated ring; list those keys in `glow`.
- Anatomy: proper silhouettes — arched backs, bent knees, claws, curved tails; weapons held in actual hands
  attached to arms; robes flare with jagged/wavy hems; stone golems have segmented boulder limbs.
- `attack` frame must read clearly (lunge, raised weapon, open jaws, casting pose).
- Max ~16 palette entries per sprite.
