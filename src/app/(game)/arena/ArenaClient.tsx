"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PaperDoll } from "@/components/game/PaperDoll";
import { useGame } from "@/components/game/GameContext";
import { Button, Modal, Panel, cn, useToast } from "@/components/ui";
import type { Appearance } from "@/lib/character/appearance";
import { CLASSES, type ClassId } from "@/lib/character/classes";
import { ARENA, RANKS } from "@/lib/arena/config";
import type { EquippedTiers } from "@/lib/sprites/hero-manifest";
import { BackToBattle } from "@/components/game/BackToBattle";

type Mode = "hero" | "trivia";
interface Rating { rating: number; wins: number; losses: number; rank?: string }
interface Player { id: string; name: string; cls: ClassId; level: number; appearance: Appearance; gear: EquippedTiers; hero: Rating & { rank: string }; trivia: Rating & { rank: string }; h2h: { w: number; l: number }; rival: boolean; online: boolean }
interface DuelRow { id: string; mode: Mode; fair: boolean; wager: number; status: string; accepted: boolean; side: "challenger" | "opponent"; foe: string; myTurn: boolean; live: boolean; winner: "me" | "foe" | null; ratingDelta: number | null; expiresAt: string; createdAt: string }
interface Lobby { me: { id: string; hero: Rating; trivia: Rating; essence: number }; players: Player[]; myRanks: Record<Mode, string>; duels: DuelRow[] }

const MODE_LABEL: Record<Mode, string> = { hero: "⚔ Hero Battle", trivia: "🧠 Trivia Duel" };
const rankIcon = (name: string) => (name === "Lasauge Champion" ? "👑" : RANKS.find((r) => r.name === name)?.icon ?? "");

export function ArenaClient() {
  const { hero, refresh } = useGame();
  const router = useRouter();
  const toast = useToast();
  const [lobby, setLobby] = useState<Lobby | null>(null);
  const [board, setBoard] = useState<Mode>("hero");
  const [target, setTarget] = useState<Player | null>(null);
  const [mode, setMode] = useState<Mode>("hero");
  const [fair, setFair] = useState(false);
  const [wager, setWager] = useState(0);

  const load = () => fetch("/api/arena").then(async (r) => r.ok && setLobby((await r.json()) as Lobby));
  useEffect(() => {
    let alive = true;
    void fetch("/api/arena").then(async (r) => r.ok && alive && setLobby((await r.json()) as Lobby));
    return () => {
      alive = false;
    };
  }, []);

  async function send() {
    if (!target) return;
    const r = await fetch("/api/arena/challenge", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ opponentId: target.id, mode, fair, wager }) });
    const d = await r.json();
    if (!r.ok) return toast(d.error ?? "Could not send the challenge.", "error");
    toast(`Challenge sent to ${target.name}!`, "success");
    setTarget(null);
    void refresh();
    router.push(`/arena/duel/${d.id}`);
  }

  /** a live trivia duel with someone who's online right now */
  async function liveDuel(p: Player) {
    const r = await fetch("/api/arena/live", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ opponentId: p.id }) });
    const d = await r.json();
    if (!r.ok) return toast(d.error ?? "Could not invite.", "error");
    router.push(`/arena/live/${d.id}`);
  }

  async function respond(id: string, accept: boolean) {
    const r = await fetch(`/api/arena/duel/${id}/respond`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accept }) });
    const d = await r.json();
    if (!r.ok) return toast(d.error ?? "Could not answer.", "error");
    void refresh();
    if (accept) router.push(`/arena/duel/${id}`);
    else void load();
  }

  if (!lobby) return <p className="p-6 text-center font-pixel">Entering the arena…</p>;
  const waiting = lobby.duels.filter((d) => d.status === "open");
  const recent = lobby.duels.filter((d) => d.status !== "open").slice(0, 10);
  const leaderboard = [
    { id: lobby.me.id, name: hero.name, cls: hero.cls, r: lobby.me[board], rank: lobby.myRanks[board], me: true },
    ...lobby.players.map((p) => ({ id: p.id, name: p.name, cls: p.cls, r: p[board], rank: p[board].rank, me: false })),
  ].sort((a, b) => b.r.rating - a.r.rating);

  return (
    <div className="space-y-4 px-3 pb-8 pt-3 lg:px-0">
      <BackToBattle />
      <section className="grid grid-cols-2 gap-2">
        {(["hero", "trivia"] as Mode[]).map((m) => (
          <div key={m} className="rounded-[10px] border-4 border-[#24304d] bg-[#2f3f66] p-2 text-center">
            <p className="font-pixel text-[12px] text-[#c8d4ff]">{MODE_LABEL[m]}</p>
            <p className="font-pixel text-[24px] text-white">{lobby.me[m].rating}</p>
            <p className="font-pixel text-[12px] text-gold-300">{rankIcon(lobby.myRanks[m])} {lobby.myRanks[m]}</p>
            <p className="text-[11px] text-[#c8d4ff]">{lobby.me[m].wins}W · {lobby.me[m].losses}L</p>
          </div>
        ))}
      </section>

      {waiting.length > 0 && (
        <Panel title="Your Duels" className="mt-8">
          <ul className="space-y-1.5">
            {waiting.map((d) => (
              <li key={d.id} className={cn("flex items-center gap-2 rounded border-2 bg-[#262e31] p-1.5", d.myTurn ? "border-gold-400" : "border-[#1d2224]")}>
                <div className="min-w-0 flex-1 text-[13px]">
                  <p className="font-pixel">{d.live ? "⚡ Live " : ""}{MODE_LABEL[d.mode]} {d.side === "challenger" ? "vs" : "from"} {d.foe}</p>
                  <p className="text-[11px] text-[#9aa3b5]">{d.fair ? "Fair Fight · " : ""}{d.wager ? `Wager ${d.wager} 💠 · ` : ""}expires {new Date(d.expiresAt).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" })}</p>
                </div>
                {d.side === "opponent" && !d.accepted ? (
                  <>
                    <Button size="sm" variant="green" onClick={() => (d.live ? router.push(`/arena/live/${d.id}`) : respond(d.id, true))}>Accept</Button>
                    <Button size="sm" variant="dark" onClick={() => respond(d.id, false)}>Decline</Button>
                  </>
                ) : (
                  <Link href={d.live ? `/arena/live/${d.id}` : `/arena/duel/${d.id}`}><Button size="sm" variant={d.myTurn ? "gold" : "dark"}>{d.myTurn ? "Play" : "View"}</Button></Link>
                )}
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel title="Challengers" className="mt-8">
        <ul className="space-y-1.5">
          {lobby.players.map((p) => (
            <li key={p.id} className="flex items-center gap-2 rounded border-2 border-[#1d2224] bg-[#262e31] p-1.5">
              <div className="relative h-14 w-12 shrink-0 overflow-hidden">
                {p.online && <span className="absolute right-0 top-1 z-10 h-3 w-3 rounded-full border-2 border-[#1d2224] bg-[#3fd35c]" aria-label="online now" />}<div className="-ml-[38px] -mt-[52px]"><PaperDoll appearance={p.appearance} cls={p.cls} gear={p.gear} scale={2} animate={false} label={p.name} /></div></div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-pixel text-[14px]">
                  {p.name} {p.rival && <span className="ml-1 rounded bg-[#d6453c] px-1 text-[10px] text-white">RIVAL</span>}
                </p>
                <p className="text-[11px] text-[#9aa3b5]">{CLASSES[p.cls].icon} Lv {p.level} {CLASSES[p.cls].name} · ⚔ {p.hero.rating} {rankIcon(p.hero.rank)} · 🧠 {p.trivia.rating} {rankIcon(p.trivia.rank)}</p>
                {p.h2h.w + p.h2h.l > 0 && <p className="font-pixel text-[11px] text-[#ffe066]">You {p.h2h.w} – {p.h2h.l} {p.name}</p>}
              </div>
              <div className="flex flex-col gap-1">
                <Button size="sm" onClick={() => { setTarget(p); setMode("hero"); setFair(false); setWager(0); }}>Challenge</Button>
                {p.online && <Button size="sm" variant="green" onClick={() => liveDuel(p)}>⚡ Live duel</Button>}
              </div>
            </li>
          ))}
          {lobby.players.length === 0 && <p className="text-center text-[13px] text-[#c9c3b6]">Nobody else is here yet.</p>}
        </ul>
      </Panel>

      <Panel title="Arena Leaderboard" className="mt-8">
        <div className="mb-2 flex gap-1.5">
          {(["hero", "trivia"] as Mode[]).map((m) => (
            <Button key={m} size="sm" variant={board === m ? "gold" : "dark"} onClick={() => setBoard(m)}>{MODE_LABEL[m]}</Button>
          ))}
        </div>
        <ol className="space-y-0.5 text-[13px]">
          {leaderboard.map((r, i) => (
            <li key={r.id} className={cn("flex justify-between border-b border-[#3a3448] py-0.5", r.me && "text-gold-300")}>
              <span>{i + 1}. {CLASSES[r.cls].icon} {r.name} <span className="text-[11px]">{rankIcon(r.rank)} {r.rank}</span></span>
              <span className="font-pixel">{r.r.rating} <span className="text-[10px] text-[#9aa3b5]">{r.r.wins}-{r.r.losses}</span></span>
            </li>
          ))}
        </ol>
        <p className="mt-2 text-center text-[11px] text-[#9aa3b5]">Ranks: 🥉 Bronze · 🥈 Silver 950+ · 🥇 Gold 1100+ · 💎 Diamond 1250+ · 👑 Lasauge Champion = #1</p>
      </Panel>

      {recent.length > 0 && (
        <Panel title="Recent Duels" className="mt-8">
          <ul className="space-y-0.5 text-[13px]">
            {recent.map((d) => (
              <li key={d.id}>
                <Link href={d.live ? `/arena/live/${d.id}` : `/arena/duel/${d.id}`} className="flex justify-between border-b border-[#3a3448] py-0.5">
                  <span>{MODE_LABEL[d.mode]} vs {d.foe}</span>
                  <span className={cn("font-pixel", d.winner === "me" ? "text-[#7be38a]" : d.winner === "foe" ? "text-[#ff8f8f]" : "text-[#9aa3b5]")}>
                    {d.status === "done" ? (d.winner === "me" ? `WIN +${d.ratingDelta ?? 0}` : d.winner === "foe" ? `LOSS −${d.ratingDelta ?? 0}` : "DRAW") : d.status}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      <p className="text-center"><Link href="/ranks" className="font-pixel text-[13px] text-[#8fd3ff] underline">All rankings →</Link></p>

      <Modal open={!!target} onClose={() => setTarget(null)} title={target ? `Challenge ${target.name}` : ""}>
        {target && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-1.5">
              {(["hero", "trivia"] as Mode[]).map((m) => (
                <button key={m} type="button" onClick={() => setMode(m)} className={cn("btn-pixel px-2 py-2 text-[13px]", mode === m ? "bg-gold-400 text-ink" : "bg-night-700 text-[#f4ecd8]")}>{MODE_LABEL[m]}</button>
              ))}
            </div>
            <p className="text-[13px] text-[#c9c3b6]">
              {mode === "hero" ? "Fight their ghost now; they get to fight yours back. Best of two — if it's 1–1, the faster win takes it." : `You both get the same ${ARENA.triviaQuestions} questions (${ARENA.triviaSeconds}s each). The rarer correct answer wins each round.`}
            </p>
            {mode === "hero" && (
              <label className="flex items-center gap-2 text-[14px]">
                <input type="checkbox" checked={fair} onChange={(e) => setFair(e.target.checked)} className="h-5 w-5" />
                <span><b>Fair Fight</b> — same level and gear for both; only class and skill matter.</span>
              </label>
            )}
            <label className="block text-[14px]">
              Wager (optional, winner takes both): <b>{wager} 💠</b>
              <input type="range" min={0} max={Math.min(ARENA.maxWager, lobby.me.essence)} step={10} value={wager} onChange={(e) => setWager(Number(e.target.value))} className="w-full" />
            </label>
            <Button block onClick={send}>Send challenge</Button>
          </div>
        )}
      </Modal>
    </div>
  );
}
