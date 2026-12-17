/* Original pixel-art characters and scenes, drawn as crisp SVG rectangles. */

export type Look = { hair: string; skin: string; shirt: string; pants: string; style: "short" | "long" | "spiky" | "cap"; accent?: string };

const SKIN_SHADE: Record<string, string> = {};
function shade(hex: string, amt = -0.18): string {
  const key = hex + amt;
  if (SKIN_SHADE[key]) return SKIN_SHADE[key];
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(c + (amt < 0 ? c * amt : (255 - c) * amt))));
  const out = `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => f(c).toString(16).padStart(2, "0")).join("")}`;
  SKIN_SHADE[key] = out;
  return out;
}

// 14 x 22 front view. H hair, h hair shade, S skin, s skin shade, E eye, W eye shine, M mouth,
// T shirt, t shirt shade, A accent, P pants, p pants shade, B shoes, C cap, c cap brim.
const HEAD: Record<Look["style"], string[]> = {
  short: [
    "....HHHHHH....",
    "...HHHHHHHH...",
    "..HHHHHHHHHH..",
    "..HHhSSSShHH..",
    "..HhSSSSSSSH..",
  ],
  long: [
    "....HHHHHH....",
    "...HHHHHHHH...",
    "..HHHHHHHHHH..",
    "..HHHSSSShHH..",
    "..HhSSSSSSSH..",
  ],
  spiky: [
    "..H.H.HH.H.H..",
    "..HHHHHHHHHH..",
    "..HHHHHHHHHH..",
    "..HhSSSSShHH..",
    "..HSSSSSSSSH..",
  ],
  cap: [
    "....CCCCCC....",
    "...CCCCCCCC...",
    "..CCCCCCCCCC..",
    "..cccccccccccc",
    "..HSSSSSSSSH..",
  ],
};

const FACE = [
  "..HSSSSSSSSs..",
  "..HSEWSSEWSs..",
  "..HSEESSEESs..",
  "...SSSSSSSs...",
  "...SSSMMSSs...",
  "....SSSSss....",
  ".....SSss.....",
];
const LONG_FACE = [
  "..HSSSSSSSSsH.",
  "..HSEWSSEWSsH.",
  "..HSEESSEESsH.",
  "..HSSSSSSSsHH.",
  "..HHSSMMSSsHH.",
  "..HHSSSSssHH..",
  "...H.SSss.H...",
];
const BODY = [
  "...TTTAATT....",
  "..TTTTAATTTt..",
  ".STTTTTTTTTtS.",
  ".TTTTTTTTTTtT.",
  ".TTTTTTTTTTtT.",
  ".STTTTTTTTTtS.",
  "..PPPPPPPPPp..",
  "..PPPPPpPPPp..",
  "..PPPP..PPPp..",
  "..PPPP..PPPp..",
  "..BBBB..BBBB..",
];

function palette(l: Look): Record<string, string> {
  return {
    H: l.hair,
    h: shade(l.hair, -0.25),
    S: l.skin,
    s: shade(l.skin),
    E: "#1d1f2b",
    W: "#ffffff",
    M: shade(l.skin, -0.45),
    T: l.shirt,
    t: shade(l.shirt),
    A: l.accent ?? shade(l.shirt, 0.35),
    P: l.pants,
    p: shade(l.pants),
    B: "#2a2a35",
    C: l.accent ?? l.shirt,
    c: shade(l.accent ?? l.shirt, -0.3),
  };
}

function rows(l: Look, upperOnly = false): string[] {
  const all = [...HEAD[l.style], ...(l.style === "long" ? LONG_FACE : FACE), ...BODY];
  return upperOnly ? all.slice(0, 17) : all;
}

/** Turns a character map into rects, with a dark outline around the sprite. */
function Sprite({ map, pal, x = 0, y = 0 }: { map: string[]; pal: Record<string, string>; x?: number; y?: number }) {
  const filled = (r: number, c: number) => map[r]?.[c] !== undefined && map[r][c] !== ".";
  const rects: React.ReactNode[] = [];
  for (let r = 0; r < map.length; r++) {
    for (let c = 0; c < map[r].length; c++) {
      if (filled(r, c)) continue;
      if (filled(r - 1, c) || filled(r + 1, c) || filled(r, c - 1) || filled(r, c + 1)) {
        rects.push(<rect key={`o${r}-${c}`} x={x + c} y={y + r} width={1} height={1} fill="#141620" />);
      }
    }
  }
  map.forEach((row, r) =>
    [...row].forEach((ch, c) => {
      if (ch !== ".") rects.push(<rect key={`${r}-${c}`} x={x + c} y={y + r} width={1} height={1} fill={pal[ch] ?? "#f0f"} />);
    }),
  );
  return <>{rects}</>;
}

export function PixelPerson({ look, size = 48, className, title }: { look: Look; size?: number; className?: string; title?: string }) {
  const map = rows(look);
  return (
    <svg
      viewBox={`-1 -1 16 ${map.length + 2}`}
      width={size * (16 / (map.length + 2))}
      height={size}
      shapeRendering="crispEdges"
      className={className}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <Sprite map={map} pal={palette(look)} />
    </svg>
  );
}

/** Head and shoulders, for avatars. */
export function PixelFace({ look, size = 36, title }: { look: Look; size?: number; title?: string }) {
  const map = rows(look).slice(0, 14);
  return (
    <svg viewBox="-1 -1 16 15" width={size} height={size} shapeRendering="crispEdges" role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <Sprite map={map} pal={palette(look)} />
    </svg>
  );
}

/** The assistant at a desk, typing on a laptop, with a diamond floor tile. Animated with CSS. */
export function WorkingScene({ look, size = 150, label }: { look: Look; size?: number; label: string }) {
  const upper = rows(look, true).map((r, i) => (i >= 12 ? r.replace(/S/g, "T") : r)); // hide hands; arms drawn separately
  const pal = palette(look);
  return (
    <svg viewBox="0 0 48 40" width={size} height={(size * 40) / 48} shapeRendering="crispEdges" role="img" aria-label={label} className="pixel-scene">
      {/* floor tile */}
      <polygon points="24,26 46,33 24,40 2,33" fill="var(--tile)" />
      <polygon points="24,27 44,33 24,39 4,33" fill="var(--tile-light)" />
      {/* chair back */}
      <rect x={15} y={14} width={18} height={14} fill="#3b3550" />
      <rect x={16} y={15} width={16} height={12} fill="#4d466a" />
      {/* person */}
      <Sprite map={upper} pal={pal} x={17} y={6} />
      {/* typing hands */}
      <g className="pixel-hand-l">
        <rect x={19} y={24} width={2} height={2} fill="#141620" />
        <rect x={19} y={24} width={2} height={1} fill={look.skin} />
      </g>
      <g className="pixel-hand-r">
        <rect x={27} y={24} width={2} height={2} fill="#141620" />
        <rect x={27} y={24} width={2} height={1} fill={look.skin} />
      </g>
      {/* desk */}
      <rect x={8} y={25} width={32} height={3} fill="#141620" />
      <rect x={9} y={25} width={30} height={2} fill="#b07a4a" />
      <rect x={9} y={27} width={30} height={1} fill="#7a5131" />
      <rect x={10} y={28} width={2} height={7} fill="#7a5131" />
      <rect x={36} y={28} width={2} height={7} fill="#7a5131" />
      {/* laptop (back facing us) */}
      <rect x={18} y={18} width={12} height={8} fill="#141620" />
      <rect x={19} y={19} width={10} height={6} fill="#c9ccd6" />
      <rect x={23} y={21} width={2} height={2} className="pixel-glow" fill={look.accent ?? "#7cf"} />
      <rect x={17} y={25} width={14} height={1} fill="#8c8fa0" />
      {/* plant */}
      <rect x={35} y={20} width={4} height={5} fill="#141620" />
      <rect x={36} y={21} width={2} height={4} fill="#c05a3a" />
      <rect x={34} y={15} width={2} height={5} fill="#3c9a4a" />
      <rect x={37} y={14} width={2} height={6} fill="#4fb85c" />
      <rect x={35} y={17} width={3} height={3} fill="#3c9a4a" />
      {/* coffee */}
      <rect x={11} y={22} width={3} height={3} fill="#141620" />
      <rect x={11} y={22} width={3} height={2} fill="#f2f2f2" />
      <rect x={12} y={20} width={1} height={1} className="pixel-steam" fill="#d8d8e8" />
      {/* thinking bubble */}
      <g className="pixel-bubble">
        <rect x={29} y={0} width={13} height={7} fill="#141620" />
        <rect x={30} y={1} width={11} height={5} fill="#fff" />
        <rect x={28} y={7} width={2} height={2} fill="#141620" />
        <rect x={28} y={7} width={1} height={1} fill="#fff" />
        <rect x={32} y={3} width={1} height={1} className="pixel-dot d1" fill="#141620" />
        <rect x={35} y={3} width={1} height={1} className="pixel-dot d2" fill="#141620" />
        <rect x={38} y={3} width={1} height={1} className="pixel-dot d3" fill="#141620" />
      </g>
    </svg>
  );
}

/** Lasauge, the assistant. */
export const LASAUGE_LOOK: Look = { hair: "#7a3fd1", skin: "#f1c7a5", shirt: "#f4b52b", pants: "#2f3a6b", style: "spiky", accent: "#ff5fa2" };
