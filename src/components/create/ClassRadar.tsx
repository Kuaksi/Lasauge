const AXES = ["DMG", "DEF", "HP", "SPD", "SUS", "UTL"];

/** Hexagonal stat radar for a class (values 0–5). */
export function ClassRadar({ values, color, size = 132 }: { values: number[]; color: string; size?: number }) {
  const c = size / 2;
  const r = size / 2 - 18;
  const pt = (i: number, v: number) => {
    const a = (Math.PI * 2 * i) / 6 - Math.PI / 2;
    return [c + Math.cos(a) * r * (v / 5), c + Math.sin(a) * r * (v / 5)];
  };
  const ring = (v: number) => AXES.map((_, i) => pt(i, v).join(",")).join(" ");
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`Stats: ${AXES.map((a, i) => `${a} ${values[i]} of 5`).join(", ")}`} shapeRendering="crispEdges">
      {[1, 2, 3, 4, 5].map((v) => <polygon key={v} points={ring(v)} fill="none" stroke="#4a4155" strokeWidth={1} />)}
      <polygon points={values.map((v, i) => pt(i, v).join(",")).join(" ")} fill={color} fillOpacity={0.55} stroke={color} strokeWidth={2} />
      {AXES.map((a, i) => {
        const [x, y] = pt(i, 6.4);
        return <text key={a} x={x} y={y + 3} textAnchor="middle" fontSize={9} fill="#e7d3a6" fontFamily="var(--font-pixel)">{a}</text>;
      })}
    </svg>
  );
}
