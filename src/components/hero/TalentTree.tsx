"use client";
import { useEffect, useRef } from "react";
import { CLASSES, type ClassId } from "@/lib/character/classes";
import { SPECS } from "@/lib/combat/abilities";
import { TALENT_TREES, canSpend, type TalentNode, type TalentRanks } from "@/lib/combat/talents";

/** Radial talent tree: 5 spec wedges around the class emblem; learned paths glow in the spec colour. */
export function TalentTree({ cls, level, ranks, pointsLeft, onSelect, selected }: { cls: ClassId; level: number; ranks: TalentRanks; pointsLeft: number; onSelect: (n: TalentNode) => void; selected?: string | null }) {
  const nodes = TALENT_TREES[cls];
  const specs = SPECS[cls];
  const wedge = 360 / specs.length;
  const angleOf = (spec: string) => -90 + wedge * specs.findIndex((s) => s.id === spec);
  const pos = (n: Pick<TalentNode, "spec" | "r" | "a">) => {
    const deg = angleOf(n.spec) + n.a * (wedge * 0.36);
    const rad = (deg * Math.PI) / 180;
    const R = 62 + n.r * 50;
    return { x: Math.cos(rad) * R, y: Math.sin(rad) * R };
  };
  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
  const colorOf = (spec: string) => specs.find((s) => s.id === spec)?.color ?? "#ffffff";
  // phones: the tree is drawn larger than the screen (bigger tap targets) and starts centred; swipe to pan
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scroller.current;
    if (el) {
      el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
      el.scrollTop = (el.scrollHeight - el.clientHeight) / 2;
    }
  }, []);

  return (
    <div ref={scroller} className="max-h-[80vh] overflow-auto rounded-[12px] overscroll-contain">
    <svg viewBox="-560 -560 1120 1120" className="mx-auto block w-full min-w-[600px] max-w-[760px] select-none" role="group" aria-label={`${CLASSES[cls].name} talent tree`}>
      <defs>
        <radialGradient id="tt-bg" cx="0" cy="0" r="560" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#2a3346" />
          <stop offset="1" stopColor="#141922" />
        </radialGradient>
        <filter id="tt-glow" x="-1" y="-1" width="3" height="3">
          <feGaussianBlur stdDeviation="6" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        {specs.map((s) => (
          <radialGradient key={s.id} id={`tt-w-${s.id}`} cx="0" cy="0" r="520" gradientUnits="userSpaceOnUse">
            <stop offset="0.1" stopColor={s.color} stopOpacity="0.28" />
            <stop offset="0.8" stopColor={s.color} stopOpacity="0" />
          </radialGradient>
        ))}
      </defs>
      <rect x="-560" y="-560" width="1120" height="1120" rx="24" fill="url(#tt-bg)" />

      {/* wedges: tinted when the spec has points */}
      {specs.map((s) => {
        const c = angleOf(s.id);
        const a0 = ((c - wedge / 2) * Math.PI) / 180;
        const a1 = ((c + wedge / 2) * Math.PI) / 180;
        const R = 520;
        const used = nodes.some((n) => n.spec === s.id && ranks[n.id]);
        return (
          <g key={s.id}>
            {used && <path d={`M0 0 L${Math.cos(a0) * R} ${Math.sin(a0) * R} A${R} ${R} 0 0 1 ${Math.cos(a1) * R} ${Math.sin(a1) * R} Z`} fill={`url(#tt-w-${s.id})`} />}
            <line x1={Math.cos(a0) * 70} y1={Math.sin(a0) * 70} x2={Math.cos(a0) * 520} y2={Math.sin(a0) * 520} stroke="#4a5468" strokeWidth="2" opacity="0.6" />
          </g>
        );
      })}

      {/* spec labels: just outside each wedge's capstone */}
      {specs.map((s) => {
        const cap = pos({ spec: s.id, r: 8, a: 0 });
        const top = cap.y < -300;
        const spent = nodes.filter((n) => n.spec === s.id && ranks[n.id]).length;
        return (
          <text key={s.id} x={Math.max(-440, Math.min(440, cap.x))} y={cap.y + (top ? -46 : 70)} textAnchor="middle" className="font-pixel" fontSize="26" fill={spent ? s.color : "#9aa3b5"}>
            {s.icon} {s.name}{spent ? ` · ${spent}` : ""}
          </text>
        );
      })}

      {/* links */}
      {nodes.flatMap((n) =>
        n.links.map((l) => {
          const p = pos(n);
          const q = l === "root" ? (() => { const rad = (angleOf(n.spec) * Math.PI) / 180; return { x: Math.cos(rad) * 62, y: Math.sin(rad) * 62 }; })() : pos(byId[l]);
          const lit = ranks[n.id] && (l === "root" || ranks[l]);
          return <line key={`${n.id}-${l}`} x1={q.x} y1={q.y} x2={p.x} y2={p.y} stroke={lit ? colorOf(n.spec) : "#6b7488"} strokeWidth={lit ? 6 : 3} opacity={lit ? 1 : 0.55} filter={lit ? "url(#tt-glow)" : undefined} />;
        }),
      )}

      {/* nodes */}
      {nodes.map((n) => {
        const p = pos(n);
        const learned = !!ranks[n.id];
        const avail = !learned && !canSpend(cls, level, ranks, n.id);
        const reachable = !learned && n.links.some((l) => l === "root" || ranks[l]);
        const color = colorOf(n.spec);
        const size = n.type === "capstone" ? 34 : n.type === "ability" ? 27 : n.type === "notable" ? 22 : 14;
        const stroke = learned ? color : avail ? "#ffffff" : reachable ? "#b9c1d0" : "#7c8598";
        const fill = learned ? "#2b2233" : "#1b2130";
        const shape =
          n.type === "notable" ? (
            <polygon points={Array.from({ length: 6 }, (_, k) => `${p.x + Math.cos((k * Math.PI) / 3) * size},${p.y + Math.sin((k * Math.PI) / 3) * size}`).join(" ")} fill={fill} stroke={stroke} strokeWidth={learned ? 6 : 4} />
          ) : (
            <circle cx={p.x} cy={p.y} r={size} fill={fill} stroke={stroke} strokeWidth={learned ? 6 : n.type === "minor" ? 3.5 : 4.5} />
          );
        return (
          <g
            key={n.id}
            role="button"
            tabIndex={0}
            aria-label={`${n.name}${learned ? ", learned" : avail ? ", available" : ""}. ${n.desc}`}
            onClick={() => onSelect(n)}
            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onSelect(n))}
            className="cursor-pointer outline-none [&:focus-visible>circle]:stroke-[#ffe066]"
            filter={learned ? "url(#tt-glow)" : undefined}
          >
            {avail && pointsLeft > 0 && <circle cx={p.x} cy={p.y} r={size + 7} fill="none" stroke="#ffffff" strokeWidth="2" opacity="0.6" className="animate-pulse" />}
            {selected === n.id && <circle cx={p.x} cy={p.y} r={size + 10} fill="none" stroke="#ffe066" strokeWidth="4" />}
            {n.type === "capstone" && <circle cx={p.x} cy={p.y} r={size - 8} fill="none" stroke={stroke} strokeWidth="2" opacity="0.7" />}
            {shape}
            {n.type !== "minor" && (
              <text x={p.x} y={p.y + size * 0.36} textAnchor="middle" fontSize={size * 1.0} opacity={learned || avail ? 1 : 0.55}>
                {n.icon}
              </text>
            )}
          </g>
        );
      })}

      {/* center emblem */}
      <circle r="58" fill="#1b2130" stroke="#c9a45a" strokeWidth="6" />
      <circle r="46" fill="none" stroke="#c9a45a" strokeWidth="2" opacity="0.6" />
      <text y="10" textAnchor="middle" fontSize="40">{CLASSES[cls].icon}</text>
      <text y="40" textAnchor="middle" className="font-pixel" fontSize="16" fill={pointsLeft > 0 ? "#8fd3ff" : "#9aa3b5"}>{pointsLeft} pts</text>
    </svg>
    </div>
  );
}
