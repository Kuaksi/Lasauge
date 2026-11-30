// MYTHIC unique art (artist B) — STYLE B cute chibi. Hand-placed 32×32 literal rows, outline #4a2a26.
// Each piece is an ORIGINAL design that only nods to a famous game; fixed colors (no tier keys).
import type { UniqueArt } from "./build";

const O = "#4a2a26";

// ── Spartan Assault Visor (warrior helmet): olive armored helmet with a big gold reflective visor ──
const spartanPal = { o: O, A: "#c3d07a", B: "#8a9c46", C: "#5e6f2e", D: "#3e4a22", k: "#34343c", K: "#5c5e68", y: "#fff6c0", x: "#ffffff", g: "#f6c843", G: "#e08c2a", r: "#a8531e" };

const spartanVisor: UniqueArt = {
  side: {
    palette: spartanPal,
    rows: [
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "............oooooo..............",
      "..........ooAAAABBoo............",
      ".........oAAABBBBBBCo...........",
      "........oAABBBBBBBBBCo..........",
      ".......oAABBBBBBBBBBBCo.........",
      ".......oABBBBBBBBBBBBBCo........",
      ".......oABBBBBBBoooooooo........",
      ".......oBBBBBBBBoyyxggggGo......",
      ".......oBBBCCCBBoyxggggGGo......",
      ".......oBBCKKKCBogggggGGro......",
      ".......oBBCKkKCBoGggggGrro......",
      ".......oBBBCCCBBorGGGrrro.......",
      ".......oCBBBBBBBoooooooo........",
      "........oCBBBBBBBBBBkKCo........",
      ".........oCCBBBBBBBkkCo.........",
      "..........ooCCCCCCCCCo..........",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
    ],
  },
  front: {
    palette: spartanPal,
    rows: [
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "...........oooooooooo...........",
      ".........ooAAAABBBBBBoo.........",
      "........oAAABBBBBBBBBBCo........",
      ".......oAABBBBBBBBBBBBCCo.......",
      ".......oABBBBBBBBBBBBBBCo.......",
      ".......oABBBBBBBBBBBBBBCo.......",
      ".......oBBooooooooooooCCo.......",
      ".......oBoyyxgggggggGGoCo.......",
      "......ooBoyxggggggggGroCoo......",
      ".....oKoBogggggggggGGroCoKo.....",
      ".....oKoBoGggggggGGGrroCoKo.....",
      "......ooBBoGGGGGGGGrroCCoo......",
      ".......oCBBoooooooooooBCDo......",
      "........oCBBBkKKKKkBBCCo........",
      ".........ooCCBkkkkBCCoo.........",
      "...........oooooooooo...........",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
    ],
  },
};

export const uniques: Record<string, UniqueArt> = {
  "spartan-visor": spartanVisor,
};
