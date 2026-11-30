"use client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { PaperDoll } from "@/components/game/PaperDoll";
import { Button, Panel, cn } from "@/components/ui";
import {
  BODY_TYPES,
  DEFAULT_APPEARANCE,
  EYE_COLORS,
  FACES,
  HAIR_COLORS,
  HAIR_STYLES,
  SKIN_TONES,
  randomAppearance,
  type Appearance,
} from "@/lib/character/appearance";
import { CLASSES, CLASS_IDS, type ClassId } from "@/lib/character/classes";
import { RACES, RACE_IDS, type RaceId } from "@/lib/character/races";
import { SPECS } from "@/lib/combat/abilities";
import { CLASS_TRAITS } from "@/lib/combat/traits";
import { NAME_MAX, suggestName, validateName } from "@/lib/character/names";
import { play } from "@/lib/client/sfx";
import type { EquippedTiers } from "@/lib/sprites/hero-manifest";
import { ClassRadar } from "./ClassRadar";
import { SkillPreview } from "./SkillPreview";

const STEPS = ["Class", "Look", "Name", "Begin"] as const;
const STARTER: EquippedTiers = { weapon: "common", helmet: "common", chest: "common", pants: "common", amulet: "common" };
/** hero size in the creator preview (the 32-px chibi drawn 5×) */
/** Scene width in CSS px → hero scale (whole steps keep the pixels crisp; ~1.25× the scene scale). */
function useSceneFit() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(390);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, dollScale: Math.min(5, Math.max(2, Math.ceil((w / 200) * 1.25))) };
}
const STAT_NAMES = { str: "STR", agi: "AGI", int: "INT", spi: "SPI" } as const;

type NameState = { status: "idle" | "checking" | "ok" | "bad"; reason?: string | null };

/** fixedName: name-login accounts — the hero is named after the login name, so the Name step is skipped. */
export function CharacterCreator({ fixedName }: { fixedName?: string | null } = {}) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [cls, setCls] = useState<ClassId>("wizard");
  const [look, setLook] = useState<Appearance>(DEFAULT_APPEARANCE);
  const [facing, setFacing] = useState<"left" | "right">("right");
  const { ref: sceneRef, dollScale } = useSceneFit();
  const [rolling, setRolling] = useState(false);
  const [name, setName] = useState(fixedName ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [flash, setFlash] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pose, setPose] = useState<"cast0" | undefined>(undefined);
  const checkSeq = useRef(0);

  // Debounced live name availability check. Local rules are derived; only the server answer is state.
  const [remote, setRemote] = useState<{ name: string; ok: boolean; reason: string | null } | null>(null);
  const localProblem = name.trim() ? validateName(name) : null;
  useEffect(() => {
    if (fixedName || !name.trim() || validateName(name)) return;
    const seq = ++checkSeq.current;
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/character/name-check?name=${encodeURIComponent(name)}`);
        const data = (await res.json()) as { available: boolean; reason: string | null; error?: string };
        if (seq !== checkSeq.current) return;
        setRemote({ name, ok: res.ok && data.available, reason: res.ok ? data.reason : (data.error ?? "Could not check name.") });
      } catch {
        if (seq === checkSeq.current) setRemote({ name, ok: false, reason: "Could not check name." });
      }
    }, 400);
    return () => clearTimeout(t);
  }, [name, fixedName]);
  const nameState: NameState = !name.trim()
    ? { status: "idle" }
    : localProblem
      ? { status: "bad", reason: localProblem }
      : remote?.name === name
        ? remote.ok
          ? { status: "ok" }
          : { status: "bad", reason: remote.reason }
        : { status: "checking" };

  const def = CLASSES[cls];
  const canNext = step === 0 || step === 1 || (step === 2 && (!!fixedName || nameState.status === "ok"));
  const nextStep = fixedName && step === 1 ? 3 : step + 1;

  function update<K extends keyof Appearance>(key: K, value: Appearance[K]) {
    setLook((l) => ({ ...l, [key]: value }));
    play("click");
  }

  function setRace(r: RaceId) {
    setLook((l) => ({ ...l, race: r, skinTone: RACES[r].skinTones.includes(l.skinTone) ? l.skinTone : RACES[r].skinTones[0] }));
    play("click");
  }

  function randomize() {
    play("dice");
    setRolling(true);
    let n = 0;
    const iv = setInterval(() => {
      setLook((l) => randomAppearance(Math.random, l.race));
      if (++n >= 6) {
        clearInterval(iv);
        setRolling(false);
      }
    }, 70);
  }

  function chooseClass(id: ClassId) {
    setCls(id);
    play("select");
    setPose("cast0");
    setTimeout(() => setPose(undefined), 500);
  }

  async function begin() {
    setSubmitting(true);
    setError(null);
    const res = await fetch("/api/character", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, cls, appearance: look }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setSubmitting(false);
      setError(data.error ?? "Something went wrong.");
      if (res.status === 409 && /name/i.test(data.error ?? "")) setStep(2);
      return;
    }
    play("flash");
    setFlash(true);
    setTimeout(() => {
      router.push("/hub?welcome=1");
      router.refresh();
    }, 650);
  }

  const stepper = (
    <ol className="flex items-center justify-center gap-1 px-2 pt-3" aria-label="Character creation steps">
      {STEPS.map((s, i) => (fixedName && s === "Name" ? null : (
        <li key={s} className="flex items-center gap-1">
          <button
            type="button"
            disabled={i > step && !(i === nextStep && canNext)}
            onClick={() => (i <= step || i === nextStep) && setStep(i)}
            aria-current={i === step ? "step" : undefined}
            className={cn(
              "font-pixel border-2 border-[#1d2224] px-2 py-1 text-[12px] focus-pixel",
              i === step ? "bg-gold-400 text-ink" : i < step ? "bg-wood-500 text-gold-300" : "bg-night-700 text-[#8f87a3]",
            )}
          >
            {fixedName && i > 2 ? i : i + 1}. {s}
          </button>
          {i < STEPS.length - 1 && <span aria-hidden className="text-[#5a5270]">›</span>}
        </li>
      )))}
    </ol>
  );

  return (
    <div className="relative mx-auto min-h-[100dvh] w-full max-w-[960px] pb-6 sm:min-h-full">
      {flash && <div className="pixel-flash pointer-events-none fixed inset-0 z-[200] bg-white" aria-hidden />}
      {stepper}

      {/* Scene: inside PH Burgers (200×85 hand-drawn), always scaled to fill the full width — never cropped */}
      <div
        ref={sceneRef}
        className="pixelated relative mt-2 w-full overflow-hidden bg-[#2a2434]"
        style={{ aspectRatio: "200 / 85", backgroundImage: "url(/sprites/scenes/ph-burgers.png)", backgroundSize: "100% 100%" }}
      >
        <div className={cn("absolute left-1/2 -translate-x-1/2", rolling && "shake")} style={{ top: `calc(${(80 / 85) * 100}% - ${61 * dollScale}px)` }}>
          <PaperDoll appearance={look} cls={cls} gear={STARTER} scale={dollScale} facing={facing} pose={pose} label={`Preview of your ${def.name}`} />
          {step === 1 && (
            <>
              <button type="button" aria-label="Face left" onClick={() => { setFacing("left"); play("click"); }} className="btn-pixel absolute -left-6 bottom-[10%] h-10 w-10 bg-night-700 text-gold-300">◀</button>
              <button type="button" aria-label="Face right" onClick={() => { setFacing("right"); play("click"); }} className="btn-pixel absolute -right-6 bottom-[10%] h-10 w-10 bg-night-700 text-gold-300">▶</button>
            </>
          )}
        </div>
        {name && step >= 2 && (
          <div className="absolute inset-x-0 top-3 text-center font-pixel text-[18px] text-gold-300 [text-shadow:2px_2px_0_#1d2224]">{name}</div>
        )}
      </div>

      <div className="px-3">
        {step === 0 && (
          <div className="space-y-3">
            <div role="radiogroup" aria-label="Choose your class" className="mt-3 grid grid-cols-5 gap-1.5">
              {CLASS_IDS.map((id) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={cls === id}
                  onClick={() => chooseClass(id)}
                  className={cn(
                    "btn-pixel flex flex-col items-center gap-1 px-0 py-2 text-[11px] leading-none",
                    cls === id ? "bg-gold-400 text-ink" : "bg-night-700 text-[#f4ecd8]",
                  )}
                >
                  <span aria-hidden className="text-[22px] leading-none">{CLASSES[id].icon}</span>
                  {CLASSES[id].name}
                </button>
              ))}
            </div>
            <Panel title={def.name} className="mt-8">
              <div className="flex gap-3">
                <div className="flex-1 space-y-1.5">
                  <p className="text-[15px] leading-snug">{def.pitch}</p>
                  <p className="text-[13px] text-[#c9c3b6]">{def.role}</p>
                  <p className="font-pixel text-[13px]">
                    Primary: <span style={{ color: def.color }}>{STAT_NAMES[def.primary]}</span>
                  </p>
                </div>
                <ClassRadar values={def.radar} color={def.color} size={124} />
              </div>
              <div className="mt-2 border-2 border-[#1d2224] bg-[#262e31]">
                <SkillPreview cls={cls} width={330} height={60} />
              </div>
              <ul className="mt-3 space-y-1.5 text-[14px]">
                {def.skills.map((s) => (
                  <li key={s.name}>
                    <span className="font-pixel text-gold-300">{s.name}</span> — {s.desc}
                  </li>
                ))}
                <li>
                  <span className="font-pixel text-[#8fd3ff]">Passive · {def.passive.name}</span> — {def.passive.desc}
                </li>
                <li>
                  <span className="font-pixel text-[#9fe0a0]">Trait · {CLASS_TRAITS[cls].name}</span> — {CLASS_TRAITS[cls].desc}
                </li>
              </ul>
              <p className="mt-3 font-pixel text-[12px] text-[#c9c3b6]">5 specializations to grow into:</p>
              <div className="mt-1 flex flex-wrap gap-1">
                {SPECS[cls].map((sp) => (
                  <span key={sp.id} title={sp.blurb} className="border-2 border-[#1d2224] px-1.5 py-0.5 font-pixel text-[11px] text-[#1d2224]" style={{ background: sp.color }}>{sp.icon} {sp.name}</span>
                ))}
              </div>
            </Panel>
          </div>
        )}

        {step === 1 && (
          <>
          <Panel title="Race" className="mt-8">
            <div role="radiogroup" aria-label="Race" className="grid grid-cols-4 gap-1.5">
              {RACE_IDS.map((r) => (
                <button
                  key={r}
                  type="button"
                  role="radio"
                  aria-checked={look.race === r}
                  onClick={() => setRace(r)}
                  className={cn("btn-pixel flex flex-col items-center px-1 py-1.5 text-[12px]", look.race === r ? "bg-gold-400 text-ink" : "bg-night-700 text-[#f4ecd8]")}
                >
                  <span aria-hidden className="text-[20px] leading-none">{RACES[r].icon}</span>
                  {RACES[r].name}
                </button>
              ))}
            </div>
            <p className="mt-2 text-[13px]">{RACES[look.race].blurb}</p>
            <p className="text-[13px] text-[#9fe0a0]">✦ {RACES[look.race].perk}</p>
            <p className="mt-1 text-[11px] text-[#ffb3a8]">Choose carefully: your race can&apos;t be changed later.</p>
          </Panel>
          <Panel title="Appearance" className="mt-8">
            <div className="space-y-3">
              <Cycler label="Body" value={BODY_TYPES[look.bodyType]} onPrev={() => update("bodyType", (look.bodyType + BODY_TYPES.length - 1) % BODY_TYPES.length)} onNext={() => update("bodyType", (look.bodyType + 1) % BODY_TYPES.length)} />
              <Cycler label="Face" value={FACES[look.face]} onPrev={() => update("face", (look.face + FACES.length - 1) % FACES.length)} onNext={() => update("face", (look.face + 1) % FACES.length)} />
              <Cycler label="Hair" value={HAIR_STYLES[look.hairStyle]} onPrev={() => update("hairStyle", (look.hairStyle + HAIR_STYLES.length - 1) % HAIR_STYLES.length)} onNext={() => update("hairStyle", (look.hairStyle + 1) % HAIR_STYLES.length)} />
              <Swatches
                label="Skin"
                colors={RACES[look.race].skinTones.map((i) => ({ name: SKIN_TONES[i].name, color: SKIN_TONES[i].colors[1] }))}
                value={Math.max(0, RACES[look.race].skinTones.indexOf(look.skinTone))}
                onChange={(v) => update("skinTone", RACES[look.race].skinTones[v])}
              />
              <Swatches label="Hair color" colors={HAIR_COLORS.map((s) => ({ name: s.name, color: s.colors[1] }))} value={look.hairColor} onChange={(v) => update("hairColor", v)} />
              <Swatches label="Eyes" colors={EYE_COLORS} value={look.eyeColor} onChange={(v) => update("eyeColor", v)} />
              <Button variant="blue" block onClick={randomize} disabled={rolling} icon={<span className={cn("inline-block", rolling && "animate-spin")}>🎲</span>}>
                Randomize
              </Button>
            </div>
          </Panel>
          </>
        )}

        {step === 2 && (
          <Panel title="Name Your Hero" className="mt-8">
            <label htmlFor="hero-name" className="font-pixel text-[13px] text-gold-300">Hero name</label>
            <div className="relative mt-1">
              <input
                id="hero-name"
                className="input-pixel pr-10"
                value={name}
                maxLength={NAME_MAX}
                autoComplete="off"
                spellCheck={false}
                onChange={(e) => setName(e.target.value)}
                aria-describedby="name-status"
                aria-invalid={nameState.status === "bad"}
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 font-pixel text-[18px]" aria-hidden>
                {nameState.status === "ok" ? <span className="text-[#2f9e4a]">✔</span> : nameState.status === "bad" ? <span className="text-[#c9423a]">✘</span> : nameState.status === "checking" ? "…" : ""}
              </span>
            </div>
            <p id="name-status" role="status" className="mt-1 min-h-5 text-[13px]">
              {nameState.status === "ok" && <span className="text-[#7be38a]">Available!</span>}
              {nameState.status === "bad" && <span className="text-[#ffb3a8]">{nameState.reason}</span>}
              {nameState.status === "checking" && <span className="text-[#c9c3b6]">Checking…</span>}
              {nameState.status === "idle" && <span className="text-[#c9c3b6]">3–16 letters, numbers, spaces, - or _</span>}
            </p>
            <Button variant="wood" size="sm" className="mt-2" onClick={() => { setName(suggestName()); play("click"); }} icon="✨">
              Suggest a name
            </Button>
          </Panel>
        )}

        {step === 3 && (
          <Panel title="Ready?" className="mt-8">
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[15px]">
              <dt className="font-pixel text-gold-300">Name</dt>
              <dd>{name}{fixedName && <span className="text-[13px] text-[#c9c3b6]"> (your login name)</span>}</dd>
              <dt className="font-pixel text-gold-300">Class</dt>
              <dd>{def.icon} {def.name}</dd>
              <dt className="font-pixel text-gold-300">Starter gear</dt>
              <dd>{def.weaponBase} and Common armor</dd>
            </dl>
            {error && <p role="alert" className="mt-3 border-2 border-[#1d2224] bg-[#8f2a2a] px-3 py-2 text-[14px] text-white">{error}</p>}
            <Button size="lg" block className="mt-4" onClick={begin} disabled={submitting}>
              {submitting ? "Forging…" : "Begin Your Legend"}
            </Button>
          </Panel>
        )}

        {step < 3 && (
          <div className="mt-4 flex gap-3">
            {step > 0 && <Button variant="dark" onClick={() => setStep(fixedName && step === 3 ? 1 : step - 1)}>Back</Button>}
            <Button block disabled={!canNext} onClick={() => { setStep(nextStep); play("select"); }}>
              Next: {STEPS[nextStep]}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

function Cycler({ label, value, onPrev, onNext }: { label: string; value: string; onPrev: () => void; onNext: () => void }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-24 font-pixel text-[13px] text-gold-300">{label}</span>
      <button type="button" onClick={onPrev} aria-label={`Previous ${label}`} className="btn-pixel h-9 w-9 bg-night-700 text-gold-300">◀</button>
      <span className="flex-1 text-center text-[15px]" aria-live="polite">{value}</span>
      <button type="button" onClick={onNext} aria-label={`Next ${label}`} className="btn-pixel h-9 w-9 bg-night-700 text-gold-300">▶</button>
    </div>
  );
}

function Swatches({ label, colors, value, onChange }: { label: string; colors: { name: string; color: string }[]; value: number; onChange: (v: number) => void }) {
  const id = useMemo(() => `sw-${label.replace(/\s/g, "")}`, [label]);
  return (
    <div>
      <span id={id} className="font-pixel text-[13px] text-gold-300">{label}: <span className="text-[#f4ecd8]">{colors[value].name}</span></span>
      <div role="radiogroup" aria-labelledby={id} className="mt-1 flex flex-wrap gap-1.5">
        {colors.map((c, i) => (
          <button
            key={c.name}
            type="button"
            role="radio"
            aria-checked={value === i}
            aria-label={c.name}
            onClick={() => onChange(i)}
            className={cn("h-8 w-8 border-[3px] focus-pixel", value === i ? "border-gold-300 shadow-[0_0_0_2px_#1d2224]" : "border-[#1d2224]")}
            style={{ backgroundColor: c.color }}
          />
        ))}
      </div>
    </div>
  );
}
