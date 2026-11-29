/** Animated pixel torch flame (CSS only), positioned absolutely by the parent. */
export function TorchFlame({ x, y, scale = 4 }: { x: number; y: number; scale?: number }) {
  const s = scale;
  return (
    <div aria-hidden className="pointer-events-none absolute" style={{ left: x - 3 * s, top: y - 7 * s, width: 7 * s, height: 8 * s }}>
      <div className="absolute rounded-full" style={{ inset: -8 * s, background: "radial-gradient(circle, rgba(255,190,90,0.35), transparent 65%)", animation: "torch 0.9s steps(3) infinite" }} />
      <div className="absolute" style={{ left: 2 * s, top: 2 * s, width: 3 * s, height: 5 * s, background: "#ff7a1f", animation: "torch 0.45s steps(2) infinite" }} />
      <div className="absolute" style={{ left: 2 * s, top: 0, width: s, height: 3 * s, background: "#ffb347", animation: "torch 0.6s steps(2) infinite reverse" }} />
      <div className="absolute" style={{ left: 3 * s, top: 3 * s, width: s, height: 3 * s, background: "#fff3c4" }} />
    </div>
  );
}
