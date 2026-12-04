"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useGame } from "@/components/game/GameContext";
import { Button, Panel, cn } from "@/components/ui";
import { CLASSES, type ClassId } from "@/lib/character/classes";
import { TIER_DEFS } from "@/lib/game/config";
import { LIVE } from "@/lib/live/config";
import { play } from "@/lib/client/sfx";
import { StrikeScene, type HeroLook } from "@/components/game/RaidStrikeScene";
import { STRIKE_DAMAGE } from "@/lib/raid/config";
import type { Tier } from "@/lib/game/config";
import type { Appearance } from "@/lib/character/appearance";
import type { EquippedTiers } from "@/lib/sprites/hero-manifest";

interface Ans { answer: string | null; tier: string | null; ms: number }
interface LiveState {
  id: string;
  phase: "invited" | "countdown" | "question" | "reveal" | "done" | "expired" | "declined";
  round: number;
  rounds: number;
  side: "challenger" | "opponent";
  foe: { id: string; name: string; cls: ClassId; appearance: Appearance; gear: EquippedTiers; online: boolean };
  prompt: string | null;
  msUntilStart: number | null;
  msLeft: number;
  iAnswered: boolean;
  foeAnswered: boolean;
  revealed: { index: number; prompt: string; mine: Ans | null; theirs: Ans | null; result: "me" | "foe" | "tie" }[];
  score: { me: number; foe: number };
  winner: "me" | "foe" | null;
  ratingDelta: number | null;
  rematchId: string | null;
  rematchAsked: string[];
}

const tierOf = (t?: string | null) => TIER_DEFS.find((d) => d.id === t);

export function LiveDuelClient({ duelId }: { duelId: string }) {
  const { hero, refresh } = useGame();
  const router = useRouter();
  const [s, setS] = useState<LiveState | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [fetchedAt, setFetchedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const lastPhase = useRef<string>("");

  // poll the server every second — both players see the same clock
  useEffect(() => {
    let alive = true;
    const poll = () =>
      fetch(`/api/arena/live/${duelId}`, { cache: "no-store" })
        .then(async (r) => {
          const d = await r.json();
          if (!alive) return;
          if (!r.ok) return setErr(d.error ?? "Could not load the duel.");
          const st = d as LiveState;
          if (st.phase !== lastPhase.current) {
            if (st.phase === "question") {
              setText("");
              setMsg(null);
            }
            if (st.phase === "reveal") play("click");
            if (st.phase === "done") void refresh();
            lastPhase.current = st.phase;
          }
          setS(st);
          setFetchedAt(Date.now());
          if (st.rematchId) router.push(`/arena/live/${st.rematchId}`);
        })
        .catch(() => {});
    void poll();
    const iv = setInterval(poll, LIVE.pollMs);
    const tick = setInterval(() => setNow(Date.now()), 200);
    return () => {
      alive = false;
      clearInterval(iv);
      clearInterval(tick);
    };
  }, [duelId, refresh, router]);

  async function accept(ok: boolean) {
    const r = await fetch(`/api/arena/duel/${duelId}/respond`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accept: ok }) });
    if (!ok) router.push("/arena");
    else if (!r.ok) setErr(((await r.json()) as { error?: string }).error ?? "Could not join.");
  }
  async function answer(e: React.FormEvent) {
    e.preventDefault();
    if (!s || !text.trim()) return;
    const r = await fetch(`/api/arena/live/${duelId}/answer`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ round: s.round, text }) });
    const d = await r.json();
    if (!r.ok) return setMsg(d.error ?? "Too late!");
    if (d.retry) {
      setMsg(d.message);
      setText("");
      return;
    }
    play("upgrade");
    setMsg(null);
    setS({ ...s, iAnswered: true });
  }
  async function rematch() {
    await fetch(`/api/arena/live/${duelId}/rematch`, { method: "POST" });
  }

  if (err) return <p className="p-6 text-center">{err} <Link href="/arena" className="underline">Back to the arena</Link></p>;
  if (!s) return <p className="p-6 text-center font-pixel">Connecting…</p>;
  const elapsed = now - fetchedAt;
  const countdown = s.msUntilStart !== null ? Math.max(0, s.msUntilStart - elapsed) : 0;
  const left = Math.max(0, s.msLeft - elapsed);
  const last = s.revealed[s.revealed.length - 1];

  return (
    <div className="space-y-3 px-3 pb-8 pt-3 lg:px-0">
      <div className="flex items-center justify-between rounded-[10px] border-4 border-[#24304d] bg-[#2f3f66] px-3 py-2">
        <div className="text-center">
          <p className="font-pixel text-[13px] text-white">{CLASSES[hero.cls].icon} You</p>
          <p className="font-pixel text-[28px] text-gold-300">{s.score.me}</p>
        </div>
        <div className="text-center">
          <p className="font-pixel text-[11px] tracking-[0.2em] text-[#c8d4ff]">⚡ LIVE · BEST OF {s.rounds}</p>
          <p className="font-pixel text-[13px] text-white">Round {Math.min(s.round + 1, s.rounds)}</p>
        </div>
        <div className="text-center">
          <p className="font-pixel text-[13px] text-white">{CLASSES[s.foe.cls].icon} {s.foe.name} <span className={cn("inline-block h-2.5 w-2.5 rounded-full", s.foe.online ? "bg-[#3fd35c]" : "bg-[#6f6a78]")} aria-label={s.foe.online ? "online" : "offline"} /></p>
          <p className="font-pixel text-[28px] text-[#ff8f8f]">{s.score.foe}</p>
        </div>
      </div>

      {s.phase === "invited" && (
        <Panel className="text-center">
          {s.side === "opponent" ? (
            <>
              <p className="font-pixel text-[16px]">{s.foe.name} challenges you to a live trivia duel!</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Button variant="green" onClick={() => accept(true)}>Join</Button>
                <Button variant="dark" onClick={() => accept(false)}>Decline</Button>
              </div>
            </>
          ) : (
            <p className="font-pixel text-[15px]">Waiting for {s.foe.name} to join… <span className="animate-pulse">●</span></p>
          )}
        </Panel>
      )}

      {s.phase === "countdown" && (
        <Panel className="text-center">
          <p className="font-pixel text-[13px] text-[#c9c3b6]">Question {s.round + 1} in</p>
          <p className="pop-in font-pixel text-[56px] text-gold-300">{Math.ceil(countdown / 1000)}</p>
        </Panel>
      )}

      {s.phase === "question" && (
        <>
          <Panel className="text-center">
            <p className="font-pixel text-[19px]">{s.prompt}</p>
            <div className="mt-2 h-2 overflow-hidden rounded bg-[#1a1626]"><div className="h-full bg-[#ffb13d]" style={{ width: `${(left / 20000) * 100}%` }} /></div>
            <p className="mt-1 font-pixel text-[13px]">{Math.ceil(left / 1000)}s</p>
          </Panel>
          <p className={cn("text-center font-pixel text-[14px]", s.foeAnswered ? "text-[#ffe066]" : "text-[#9aa3b5]")}>{s.foeAnswered ? `⚡ ${s.foe.name} answered!` : `${s.foe.name} is thinking…`}</p>
          {s.iAnswered ? (
            <p className="text-center font-pixel text-[15px] text-[#9fe0a0]">✓ Locked in — waiting for the reveal</p>
          ) : (
            <form onSubmit={answer} className="space-y-2">
              <label htmlFor="live-answer" className="sr-only">Your answer</label>
              <input id="live-answer" autoFocus autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} className="input-pixel w-full" placeholder="Type an answer…" />
              {msg && <p role="alert" className="text-center text-[13px] text-[#ffb3a8]">{msg}</p>}
              <Button type="submit" block>Lock in</Button>
            </form>
          )}
        </>
      )}

      {s.phase === "reveal" && last && (
        <>
          <RoundStrike key={last.index} r={last} me={hero} foe={{ ...s.foe, pet: null }} />
          <RoundCard r={last} foe={s.foe.name} big />
        </>
      )}

      {s.phase === "done" && (
        <Panel className="text-center">
          <p className={cn("pop-in font-pixel text-[36px] [text-shadow:3px_3px_0_#1d2224]", s.winner === "me" ? "text-gold-300" : s.winner === "foe" ? "text-[#ff6b6b]" : "text-white")}>{s.winner === "me" ? "YOU WIN!" : s.winner === "foe" ? "DEFEAT" : "DRAW"}</p>
          {s.ratingDelta ? <p className="font-pixel text-[14px]">{s.winner === "me" ? "+" : "−"}{s.ratingDelta} trivia rating</p> : null}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button onClick={rematch} disabled={s.rematchAsked.includes(hero.id)}>{s.rematchAsked.includes(hero.id) ? "Waiting…" : s.rematchAsked.length ? "Accept rematch!" : "Rematch"}</Button>
            <Button variant="dark" onClick={() => router.push("/arena")}>Arena</Button>
          </div>
        </Panel>
      )}

      {(s.phase === "expired" || s.phase === "declined") && <Panel className="text-center"><p className="font-pixel">This invite {s.phase === "declined" ? "was declined" : "expired"}.</p></Panel>}

      {s.revealed.length > 0 && s.phase !== "reveal" && (
        <div className="space-y-2">
          {s.revealed.map((r) => <RoundCard key={r.index} r={r} foe={s.foe.name} />)}
        </div>
      )}
    </div>
  );
}

/** The round's winner hits the loser with their special hit (your opponent hits from the right). */
function RoundStrike({ r, me, foe }: { r: LiveState["revealed"][number]; me: HeroLook; foe: HeroLook }) {
  const foeWins = r.result === "foe";
  const a = foeWins ? r.theirs : r.mine;
  const tier = (a?.tier ?? null) as Tier | null;
  const caption = r.result === "me" ? `Round ${r.index + 1}: you win it!` : foeWins ? `Round ${r.index + 1}: ${foe.name} wins it` : `Round ${r.index + 1}: tie!`;
  return (
    <StrikeScene
      attacker={foeWins ? foe : me}
      target={{ kind: "hero", look: foeWins ? me : foe }}
      flip={foeWins}
      tier={tier}
      dealt={tier ? STRIKE_DAMAGE[tier] : 0}
      caption={caption}
    />
  );
}

function RoundCard({ r, foe, big }: { r: LiveState["revealed"][number]; foe: string; big?: boolean }) {
  const cell = (a: Ans | null, who: string, won: boolean) => {
    const t = tierOf(a?.tier);
    return (
      <div className={cn("rounded border-2 p-2 text-center", won ? "border-gold-400 bg-[#3a3420]" : "border-[#1d2224] bg-[#262e31]")}>
        <p className="text-[11px] text-[#9aa3b5]">{who}</p>
        <p className={cn("font-pixel", big ? "text-[18px]" : "text-[14px]")}>{a?.answer ?? "—"}</p>
        <span className="inline-block border border-black px-1 font-pixel text-[10px] text-[#1d2224]" style={{ background: t?.color ?? "#6f6a78" }}>{t?.label ?? "miss"}</span>
        {a?.tier && <span className="ml-1 text-[10px] text-[#9aa3b5]">{(a.ms / 1000).toFixed(1)}s</span>}
      </div>
    );
  };
  return (
    <div className={cn(big && "pop-in")}>
      <p className="mb-1 text-[12px] text-[#9aa3b5]">{r.index + 1}. {r.prompt}</p>
      <div className="grid grid-cols-2 gap-2">
        {cell(r.mine, "You", r.result === "me")}
        {cell(r.theirs, foe, r.result === "foe")}
      </div>
    </div>
  );
}
