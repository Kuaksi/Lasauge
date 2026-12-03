"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { PetSprite } from "@/components/game/PetSprite";
import { useGame } from "@/components/game/GameContext";
import { LasaugeCelebration } from "@/components/game/LasaugeCelebration";
import { composeHero } from "@/lib/client/hero-compositor";
import { cn } from "@/components/ui";
import { play, playClip } from "@/lib/client/sfx";
import { TITLE_SECRETS } from "@/lib/game/secrets";
import { BUILDINGS, BUILDING_BY_ID, BURGER_SIGN, CAT_PATH, MAP_H, MAP_W, SPAWN, TILE, doorAt, type Building } from "@/lib/town/layout";
import { canStand, findPath, moveWithCollision, nearestWalkable, slideMove, type Pt } from "@/lib/town/walk";
import { TOWN_CHAT, TOWN_LIVE, VEHICLES } from "@/lib/town/vehicles";
import { Joystick } from "./Joystick";
import { Rider } from "./Rider";
import { TownChat, type ChatMessage } from "./TownChat";
import { Bubble, TownPlayers, type TownLook, type TownPlayer } from "./TownPlayers";
import { Townsfolk } from "./Townsfolk";

/** walking speed, tiles per second */
const SPEED = 5.2;
const POS_KEY = "lasauge:town-pos";

const coarse = () => window.matchMedia("(pointer: coarse)").matches;
function useCoarsePointer() {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia("(pointer: coarse)");
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    coarse,
    () => false,
  );
}

/** the door tile in front of a building (where you stand to go in) */
const doorSpot = (b: Building): Pt => ({ x: b.door!.x + b.door!.w / 2, y: b.y + b.h + 0.75 });

/**
 * The town: a top-down city to run around in. Arrows/WASD or click on PC; joystick or tap on phones.
 * Walk up to a building and press Enter (or the big button) to go in; tapping a building walks you there.
 */
export function TownMap() {
  const { hero, refresh } = useGame();
  const router = useRouter();
  const params = useSearchParams();
  const touch = useCoarsePointer();

  // ── viewport size → scale (phones 2×, wide screens 4×) ─────────────────────
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 390, h: 560 });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => {
      const top = el.getBoundingClientRect().top + window.scrollY;
      const phone = window.innerWidth < 640;
      const navH = phone ? 76 : window.innerWidth >= 1024 ? 16 : 24;
      setSize({ w: el.clientWidth, h: Math.max(320, window.innerHeight - top - navH) });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    window.addEventListener("resize", fit);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, []);
  const S = size.w >= 900 ? 4 : 2;
  const T = TILE * S;
  /** hero drawn at the map's pixel size (≈2 tiles tall) */
  const HS = S;

  // ── hero state: position lives in refs (moved by the animation loop), view state in React ──
  const pos = useRef<Pt>({ ...SPAWN });
  const pet = useRef<Pt>({ x: SPAWN.x - 1, y: SPAWN.y });
  const trail = useRef<Pt[]>([]);
  const keys = useRef({ l: false, r: false, u: false, d: false });
  const stick = useRef<Pt>({ x: 0, y: 0 });
  const path = useRef<Pt[] | null>(null);
  const goal = useRef<Building | null>(null);
  const world = useRef<HTMLDivElement>(null);
  const heroEl = useRef<HTMLDivElement>(null);
  const petEl = useRef<HTMLDivElement>(null);
  const [facing, setFacing] = useState<"left" | "right">("right");
  /** which way the hero shows: walking up = back, down = front, sideways = side */
  const [look, setLook] = useState<"front" | "back" | "side">("front");
  const [moving, setMoving] = useState(false);
  const [near, setNear] = useState<Building | null>(null);
  const leaving = useRef(false);
  // what the town tells the server about me (read by the pulse loop)
  const live = useRef({ look: "front" as "front" | "back" | "side", facing: "right" as "left" | "right", moving: false });
  useEffect(() => {
    live.current = { look, facing, moving };
  }, [look, facing, moving]);
  const riding = hero.riding ?? null;
  const ridingRef = useRef(riding);
  useEffect(() => {
    ridingRef.current = riding;
  }, [riding]);
  const scale = useRef({ S, w: size.w, h: size.h });
  useEffect(() => {
    scale.current = { S, w: size.w, h: size.h };
  }, [S, size.w, size.h]);

  const enter = useCallback(
    (b: Building) => {
      if (!b.href || leaving.current) return;
      leaving.current = true;
      try {
        sessionStorage.setItem(POS_KEY, JSON.stringify(doorSpot(b)));
      } catch {}
      play("click");
      router.push(b.href);
    },
    [router],
  );
  const enterRef = useRef(enter);
  useEffect(() => {
    enterRef.current = enter;
  }, [enter]);

  // warm up the side and back views so turning around never flickers
  useEffect(() => {
    for (const view of ["side", "back"] as const) void composeHero({ appearance: hero.appearance, cls: hero.cls, gear: hero.gear, view }).catch(() => {});
  }, [hero.appearance, hero.cls, hero.gear]);

  // ── keyboard ──────────────────────────────────────────────────────────────
  useEffect(() => {
    const map: Record<string, keyof typeof keys.current> = { ArrowLeft: "l", a: "l", A: "l", ArrowRight: "r", d: "r", D: "r", ArrowUp: "u", w: "u", W: "u", ArrowDown: "d", s: "d", S: "d" };
    const down = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const k = map[e.key];
      if (k) {
        keys.current[k] = true;
        path.current = null;
        goal.current = null;
        e.preventDefault();
      } else if (e.key === "Enter" || e.key === "e" || e.key === "E") {
        const b = nearRef.current;
        if (b && !b.secret) enterRef.current(b);
      }
    };
    const up = (e: KeyboardEvent) => {
      const k = map[e.key];
      if (k) keys.current[k] = false;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);
  const nearRef = useRef<Building | null>(null);

  // ── the game loop ─────────────────────────────────────────────────────────
  useEffect(() => {
    // a fresh start every time the town shows: no held joystick/keys, no half-walked path, not "leaving"
    leaving.current = false;
    stick.current = { x: 0, y: 0 };
    keys.current = { l: false, r: false, u: false, d: false };
    path.current = null;
    goal.current = null;
    // come back out of the door you went into
    try {
      const saved = JSON.parse(sessionStorage.getItem(POS_KEY) ?? "null") as Pt | null;
      if (saved && canStand(saved)) {
        pos.current = { ...saved };
        pet.current = { x: saved.x, y: saved.y + 0.6 };
      }
    } catch {}
    // never start inside something solid
    if (!canStand(pos.current)) {
      const n = nearestWalkable(Math.floor(pos.current.x), Math.floor(pos.current.y));
      pos.current = n ? { x: n.x + 0.5, y: n.y + 0.75 } : { ...SPAWN };
    }
    // secret doors only pull you in after you've stepped away from the one you came out of
    const tileOf = (p: Pt) => doorAt(Math.floor(p.x), Math.floor(p.y - 0.01));
    let armed = !tileOf(pos.current)?.secret;
    let raf = 0;
    let last = performance.now();
    let face: "left" | "right" = "right";
    let wasMoving = false;
    let lookNow: "front" | "back" | "side" = "front";
    const setLookIf = (l: "front" | "back" | "side") => {
      if (l !== lookNow) {
        lookNow = l;
        setLook(l);
      }
    };
    let lastNear: Building | null = null;
    const place = () => {
      const { S: s, w, h } = scale.current;
      const t = TILE * s;
      const p = pos.current;
      // camera follows the hero, clamped to the map
      const mapW = MAP_W * t, mapH = MAP_H * t;
      const cx = Math.max(Math.min(0, w - mapW), Math.min(0, w / 2 - p.x * t));
      const cy = Math.max(Math.min(0, h - mapH), Math.min(0, h / 2 - p.y * t));
      const ox = mapW < w ? (w - mapW) / 2 : cx;
      const oy = mapH < h ? (h - mapH) / 2 : cy;
      if (world.current) world.current.style.transform = `translate3d(${Math.round(ox)}px, ${Math.round(oy)}px, 0)`;
      const hs = s;
      if (heroEl.current) {
        heroEl.current.style.transform = `translate3d(${Math.round(p.x * t - 32 * hs)}px, ${Math.round(p.y * t - 61 * hs)}px, 0)`;
        heroEl.current.style.zIndex = String(Math.round(p.y * 10));
      }
      if (petEl.current) {
        const q = pet.current;
        petEl.current.style.transform = `translate3d(${Math.round(q.x * t - 8 * s)}px, ${Math.round(q.y * t - 16 * s)}px, 0)`;
        petEl.current.style.zIndex = String(Math.round(q.y * 10));
      }
    };
    const tick = (now: number) => {
      // a slow frame (busy phone) still covers the full distance, in small collision steps; only very long
      // pauses (tab in the background) are cut short
      const dt = Math.min(0.12, (now - last) / 1000);
      last = now;
      let vx = (keys.current.r ? 1 : 0) - (keys.current.l ? 1 : 0) + stick.current.x;
      let vy = (keys.current.d ? 1 : 0) - (keys.current.u ? 1 : 0) + stick.current.y;
      if ((vx || vy) && path.current) {
        path.current = null;
        goal.current = null;
      }
      if (!vx && !vy && path.current?.length) {
        // skip waypoints we've reached and head for the next one in the same frame: a frame with no speed
        // would count as stopping and flash the front-facing sprite mid-walk
        while (path.current?.length) {
          const wp = path.current[0];
          const dx = wp.x - pos.current.x, dy = wp.y - pos.current.y;
          const d = Math.hypot(dx, dy);
          if (d >= 0.12) {
            vx = dx / d;
            vy = dy / d;
            break;
          }
          path.current.shift();
          if (!path.current.length) {
            path.current = null;
            const g = goal.current;
            goal.current = null;
            if (g) enterRef.current(g);
          }
        }
      }
      const mag = Math.hypot(vx, vy);
      if (mag > 1) {
        vx /= mag;
        vy /= mag;
      }
      const isMoving = mag > 0.05;
      if (!canStand(pos.current)) {
        const n = nearestWalkable(Math.floor(pos.current.x), Math.floor(pos.current.y));
        if (n) pos.current = { x: n.x + 0.5, y: n.y + 0.75 };
      }
      if (isMoving) {
        const before = pos.current;
        const sp = SPEED * (ridingRef.current ? (VEHICLES[ridingRef.current]?.speed ?? 1) : 1);
        const steps = Math.max(1, Math.ceil(dt / 0.025));
        const steer = !path.current; // stick/keys slide along walls at full speed; paths already go around them
        for (let i = 0; i < steps; i++) {
          const h = (dt / steps) * sp;
          pos.current = steer ? slideMove(pos.current, vx * h, vy * h) : moveWithCollision(pos.current, vx * h, vy * h);
        }
        // stuck on a path step (blocked)? drop the path
        if (path.current && pos.current.x === before.x && pos.current.y === before.y) {
          path.current = null;
          goal.current = null;
        }
        if (Math.abs(vx) > 0.2) {
          const f = vx < 0 ? "left" : "right";
          if (f !== face) {
            face = f;
            setFacing(f);
          }
        }
        // mostly vertical → back/front, otherwise side
        setLookIf(Math.abs(vy) > Math.abs(vx) * 1.1 ? (vy < 0 ? "back" : "front") : "side");
        trail.current.push({ ...pos.current });
        if (trail.current.length > 120) trail.current.shift();
        // secret doors: walking up into them goes in
        const tx = Math.floor(pos.current.x), ty = Math.floor(pos.current.y - 0.01);
        const db = doorAt(tx, ty);
        if (!db?.secret) armed = true;
        else if (armed && vy < -0.3 && ty === db.y + db.h) enterRef.current(db);
      }
      if (isMoving !== wasMoving) {
        wasMoving = isMoving;
        setMoving(isMoving);
        // standing still: keep showing your back if you were walking up, otherwise face the viewer
        if (!isMoving) setLookIf(lookNow === "back" ? "back" : "front");
      }
      // pet follows ~1.4 tiles behind along the trail
      const tr = trail.current;
      let want = tr.length ? tr[0] : pet.current;
      let acc = 0;
      for (let i = tr.length - 1; i > 0; i--) {
        acc += Math.hypot(tr[i].x - tr[i - 1].x, tr[i].y - tr[i - 1].y);
        if (acc >= 1.4) {
          want = tr[i - 1];
          break;
        }
      }
      if (acc < 1.4 && tr.length) want = pet.current;
      pet.current = { x: pet.current.x + (want.x - pet.current.x) * Math.min(1, dt * 8), y: pet.current.y + (want.y - pet.current.y) * Math.min(1, dt * 8) };
      // standing at a door?
      const tx = Math.floor(pos.current.x), ty = Math.floor(pos.current.y - 0.01);
      const nb = doorAt(tx, ty);
      const n = nb && !nb.secret ? nb : null;
      if (n !== lastNear) {
        lastNear = n;
        nearRef.current = n;
        setNear(n);
      }
      place();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  // ── tap / click to walk (or to a building's door) ─────────────────────────
  function onMapPointer(e: React.PointerEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest("button, a, [data-no-walk]")) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const tx = Math.floor((e.clientX - rect.left) / T), ty = Math.floor((e.clientY - rect.top) / T);
    const b = BUILDINGS.find((bl) => bl.href && bl.door && tx >= bl.x && tx < bl.x + bl.w && ty >= bl.y && ty < bl.y + bl.h);
    const dest = b ? doorSpot(b) : nearestWalkable(tx, ty);
    if (!dest) return;
    const p = findPath(pos.current, dest);
    if (!p) return;
    path.current = p.length ? p : [{ x: dest.x, y: Math.floor(dest.y) + 0.75 }];
    goal.current = b ?? null;
  }

  // ── secrets: the PH Burgers sign burger and the cat (tap 3×) ──────────────
  const [burger, setBurger] = useState<"new" | "had" | null>(null);
  async function secretBurger() {
    playClip("ph-burger", 0.6);
    const res = await fetch("/api/secret/burger", { method: "POST" });
    if (!res.ok) return;
    const data = (await res.json()) as { item: { name: string } | null };
    setBurger(data.item ? "new" : "had");
    if (data.item) void refresh();
    setTimeout(() => setBurger((b) => (b === "had" ? null : b)), 2500);
  }
  const catTaps = useRef<number[]>([]);
  const [foot, setFoot] = useState<{ isNew: boolean } | null>(null);
  async function tapCat() {
    const now = Date.now();
    catTaps.current = [...catTaps.current.filter((t) => now - t < 2500), now];
    if (catTaps.current.length < 3) return;
    catTaps.current = [];
    play("hit");
    setFoot({ isNew: false });
    const res = await fetch("/api/secret/foot", { method: "POST" });
    if (!res.ok) return;
    const data = (await res.json()) as { isNew: boolean };
    setFoot({ isNew: data.isNew });
    if (data.isNew) void refresh();
  }

  // ── live town: who else is here, and the chat ─────────────────────────────
  const [players, setPlayers] = useState<TownPlayer[]>([]);
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [skew, setSkew] = useState(0);
  const [clock, setClock] = useState(0);
  const lastAt = useRef<string | null>(null);
  const addChat = useCallback((msgs: ChatMessage[]) => {
    if (!msgs.length) return;
    lastAt.current = msgs.reduce((a, m) => (!a || m.at > a ? m.at : a), lastAt.current);
    setChat((c) => {
      const ids = new Set(c.map((m) => m.id));
      return [...c, ...msgs.filter((m) => !ids.has(m.id))].sort((a, b) => a.at.localeCompare(b.at)).slice(-50);
    });
  }, []);
  useEffect(() => {
    let alive = true;
    let busy = false;
    const pulse = async () => {
      if (busy || leaving.current || document.visibilityState !== "visible") return;
      busy = true;
      try {
        const l = live.current;
        const tlook: TownLook = l.look === "side" ? (l.facing === "left" ? "side-left" : "side-right") : l.look;
        const r = await fetch("/api/town/pulse", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ x: pos.current.x, y: pos.current.y, look: tlook, moving: l.moving, since: lastAt.current }),
        });
        if (!r.ok || !alive) return;
        const d = (await r.json()) as { players: TownPlayer[]; chat: ChatMessage[]; now: string };
        setPlayers(d.players);
        setSkew(Date.parse(d.now) - Date.now());
        addChat(d.chat);
      } catch {
      } finally {
        busy = false;
      }
    };
    void pulse();
    const iv = setInterval(() => void pulse(), TOWN_LIVE.pulseMs);
    const tick = setInterval(() => setClock(Date.now()), 1000);
    const bye = () => navigator.sendBeacon?.("/api/town/leave");
    window.addEventListener("pagehide", bye);
    return () => {
      alive = false;
      clearInterval(iv);
      clearInterval(tick);
      window.removeEventListener("pagehide", bye);
      bye();
    };
  }, [addChat]);
  /** recent lines float over the speaker's head */
  const bubbles: Record<string, string> = {};
  for (const m of chat) if (clock && clock + skew - Date.parse(m.at) < TOWN_CHAT.bubbleMs) bubbles[m.fromId] = m.text;
  const liveIds = new Set(players.map((p) => p.id));

  // ── ride ──────────────────────────────────────────────────────────────────
  const [rideBusy, setRideBusy] = useState(false);
  async function toggleRide() {
    const v = hero.vehicles?.[0];
    if (!v || rideBusy) return;
    setRideBusy(true);
    play(riding ? "click" : "upgrade");
    await fetch("/api/town/ride", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ vehicle: riding ? null : v }) }).catch(() => null);
    await refresh();
    setRideBusy(false);
  }

  // ── welcome banner ────────────────────────────────────────────────────────
  const [dismissed, setDismissed] = useState(false);
  const banner = dismissed ? null : params.get("welcome") ? `Welcome to town, ${hero.name}! Run around and explore.` : null;
  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setDismissed(true), 6000);
    return () => clearTimeout(t);
  }, [banner]);

  const ph = BUILDING_BY_ID.phburgers;
  const questBoard = BUILDING_BY_ID.quest;
  return (
    <div ref={box} className="relative w-full overflow-hidden bg-[#3d6b34] lg:rounded-[10px]" style={{ height: size.h }}>
      <div
        ref={world}
        onPointerDown={onMapPointer}
        className="absolute left-0 top-0 touch-none will-change-transform"
        style={{ width: MAP_W * T, height: MAP_H * T, backgroundImage: "url(/sprites/town/map.png)", backgroundSize: "100% 100%", imageRendering: "pixelated" }}
      >
        {/* building name signs (secret places have none) */}
        {BUILDINGS.filter((b) => b.label).map((b) => (
          <span
            key={b.id}
            className="pointer-events-none absolute -translate-x-1/2 whitespace-nowrap rounded-md border-2 border-[#1d2224] bg-[#1d2224]/80 px-1.5 py-0.5 font-pixel text-white shadow-[0_2px_0_#000]"
            style={{ left: (b.x + b.w / 2) * T, top: b.y * T + (b.id === "gate" ? T * 0.2 : -T * 0.15), fontSize: S >= 4 ? 15 : 11, zIndex: 900 }}
          >
            {b.icon} {b.label}
          </span>
        ))}
        {!hero.quest.finished && (
          <span className="bob pointer-events-none absolute -translate-x-1/2 rounded-md bg-k-yellow px-2 py-0.5 font-pixel text-ink shadow-[0_3px_0_#d9a400]" style={{ left: (questBoard.x + questBoard.w / 2) * T, top: questBoard.y * T - T * 1.1, fontSize: S >= 4 ? 18 : 13, zIndex: 901 }}>
            !
          </span>
        )}
        {/* 🍔 shh */}
        <button
          type="button"
          aria-label="PH Burgers sign"
          onClick={() => void secretBurger()}
          className="absolute block cursor-default"
          style={{ left: ph.x * T + BURGER_SIGN.x * S, top: ph.y * T + BURGER_SIGN.y * S, width: BURGER_SIGN.w * S, height: BURGER_SIGN.h * S, zIndex: 5 }}
        />
        {burger === "had" && (
          <span className="pop-in pointer-events-none absolute font-pixel text-[13px] text-white [text-shadow:2px_2px_0_#000]" style={{ left: ph.x * T + BURGER_SIGN.x * S - 20, top: ph.y * T + BURGER_SIGN.y * S - 24, zIndex: 999 }}>
            🍔 Still delicious.
          </span>
        )}
        {/* 🐈 the plaza cat (tap it 3 times…) */}
        <div
          aria-hidden
          data-no-walk
          onPointerDown={(e) => {
            e.stopPropagation();
            void tapCat();
          }}
          className="town-cat absolute cursor-default"
          style={{ top: CAT_PATH.y * T - 40 * (S / 2), ["--cat-from" as string]: `${CAT_PATH.x0 * T}px`, ["--cat-to" as string]: `${CAT_PATH.x1 * T}px`, ["--cat-s" as string]: S / 2, zIndex: Math.round(CAT_PATH.y * 10) }}
        />
        {/* the leaderboard's top 10 strolling around */}
        <Townsfolk S={S} hide={liveIds} />
        {/* real players who are in town right now */}
        <TownPlayers S={S} players={players} bubbles={bubbles} />
        {/* pet + hero */}
        {hero.pet && !riding && (
          <div ref={petEl} className="pointer-events-none absolute left-0 top-0">
            <span className={cn("bob inline-block", facing === "right" && "-scale-x-100")}>
              <PetSprite sprite={hero.pet.sprite} size={16 * S} grade={hero.pet.grade} label={`Your pet ${hero.pet.name}`} />
            </span>
          </div>
        )}
        <div ref={heroEl} className={cn("pointer-events-none absolute left-0 top-0", moving && (riding ? "ride-rumble" : "walk-bob"))}>
          {bubbles[hero.id] && <Bubble text={bubbles[hero.id]} S={S} high={!!riding} />}
          <Rider appearance={hero.appearance} cls={hero.cls} gear={hero.gear} scale={HS} view={look} facing={facing} riding={riding} label={`${hero.name} in town`} />
        </div>
      </div>

      {/* HUD over the map */}
      {banner && (
        <div role="status" className="pop-in absolute inset-x-3 top-3 z-[1000] flex items-center gap-2 rounded-[10px] bg-k-green py-2 pl-3 pr-1.5 text-[14px] font-bold text-white shadow-[0_4px_0_#4a9e2a]">
          <span className="flex-1 text-center">{banner}</span>
          <button type="button" aria-label="Dismiss" onClick={() => setDismissed(true)} className="flex h-7 w-7 shrink-0 items-center justify-center rounded bg-black/25 text-[14px] leading-none">✕</button>
        </div>
      )}
      {!banner && !hero.quest.finished && (
        <button type="button" onClick={() => router.push("/quest")} className="btn-pixel absolute left-2 top-2 z-[1000] flex items-center gap-1.5 bg-k-yellow px-3 py-1.5 font-pixel text-[13px] text-ink">
          📜 {hero.quest.started ? "Continue Daily Quest" : "Start Daily Quest"}
        </button>
      )}
      <TownChat messages={chat} meId={hero.id} onSent={(m) => { addChat([m]); setClock(Date.now()); }} />
      {hero.vehicles && hero.vehicles.length > 0 && (
        <button
          type="button"
          onClick={() => void toggleRide()}
          disabled={rideBusy}
          aria-pressed={!!riding}
          className={cn("btn-pixel absolute right-2 top-14 z-[1000] flex items-center gap-1.5 px-3 py-1.5 font-pixel text-[13px]", riding ? "bg-[#d6453c] text-white" : "bg-k-yellow text-ink")}
        >
          🛺 {riding ? "Get off" : `Ride ${VEHICLES[hero.vehicles[0]]?.name.split(" ")[0] ?? ""}`}
        </button>
      )}
      {near && (
        <button
          type="button"
          onClick={() => enter(near)}
          className="btn-pixel pop-in absolute bottom-4 right-3 z-[1000] flex items-center gap-2 bg-k-green px-4 py-3 font-pixel text-[17px] text-white sm:right-1/2 sm:translate-x-1/2"
        >
          <span aria-hidden className="text-[22px]">{near.icon}</span> Enter {near.label}
          {!touch && <kbd className="ml-1 rounded bg-black/25 px-1.5 text-[12px]">E</kbd>}
        </button>
      )}
      {touch ? (
        <Joystick onMove={(v) => (stick.current = v)} />
      ) : (
        <span aria-hidden className="pointer-events-none absolute bottom-2 left-2 z-[1000] rounded bg-black/40 px-2 py-0.5 font-pixel text-[11px] text-white/90">
          WASD / arrows to run · click to walk · E to enter
        </span>
      )}

      {burger === "new" && <LasaugeCelebration itemName="PH Burger Hat" />}
      {foot &&
        createPortal(
          <button type="button" aria-label="Close" onClick={() => setFoot(null)} className="fixed inset-0 z-[150] flex flex-col items-center justify-center gap-3 bg-black/70 p-6">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={TITLE_SECRETS.foot.image} alt="Bryan's Foot" className="foot-pop w-[min(70vw,320px)] rounded-[12px] border-4 border-[#1d2224] shadow-[0_6px_0_#1d2224]" />
            <span className="font-pixel text-[22px] text-gold-300 [text-shadow:2px_2px_0_#000]">🦶 You found Bryan&apos;s Foot!</span>
            <span className="font-pixel text-[13px] text-white">{foot.isNew ? "New title unlocked: “Bryan’s Foot”" : "Tap anywhere to close"}</span>
          </button>,
          document.body,
        )}
      <style>{`
        .town-cat { width: 48px; height: 48px; background: url(/sprites/scenes/cat.png) 0 0 / 288px 48px; image-rendering: pixelated; transform-origin: 0 0;
          animation: cat-frames 0.5s steps(4) infinite, town-cat-path 24s linear infinite; }
        .walk-bob > * { animation: walk-bob 0.32s steps(2) infinite; }
        .ride-rumble > * { animation: ride-rumble 0.18s steps(2) infinite; }
        @keyframes ride-rumble { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-1px); } }
        @keyframes walk-bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-3px); } }
        @keyframes cat-frames { from { background-position-x: 0; } to { background-position-x: -192px; } }
        @keyframes town-cat-path {
          0% { left: var(--cat-from); transform: scale(var(--cat-s)) scaleX(1); } 45% { left: var(--cat-to); transform: scale(var(--cat-s)) scaleX(1); }
          50% { left: var(--cat-to); transform: scale(var(--cat-s)) scaleX(-1); } 95% { left: var(--cat-from); transform: scale(var(--cat-s)) scaleX(-1); } 100% { left: var(--cat-from); transform: scale(var(--cat-s)) scaleX(1); }
        }
        .foot-pop { animation: foot-pop 0.55s cubic-bezier(.2,1.6,.4,1) both, foot-wiggle 0.9s ease-in-out 0.55s infinite; }
        @keyframes foot-pop { from { transform: scale(0) rotate(-40deg); } to { transform: scale(1) rotate(0); } }
        @keyframes foot-wiggle { 0%, 100% { transform: rotate(-4deg); } 50% { transform: rotate(4deg); } }
      `}</style>
    </div>
  );
}
