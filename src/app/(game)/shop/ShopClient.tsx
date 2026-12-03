"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ItemIcon } from "@/components/game/ItemIcon";
import { PaperDoll } from "@/components/game/PaperDoll";
import { useGame } from "@/components/game/GameContext";
import { Modal, cn, useToast } from "@/components/ui";
import { CLASSES, type ClassId } from "@/lib/character/classes";
import { SLOT_META, type Slot } from "@/lib/game/config";
import { play } from "@/lib/client/sfx";
import type {
  EquippedTiers,
  HeroView,
  PoseName,
} from "@/lib/sprites/hero-manifest";
import type { Appearance } from "@/lib/character/appearance";

type Currency = "gold" | "essence";
interface ShopItem {
  id: string;
  set: string;
  name: string;
  slot: Slot;
  cls: ClassId | null;
  lore: string;
  price: { gold: number; essence: number };
  owned: boolean;
  forYou: boolean;
}
interface Drop {
  set: string;
  live: boolean;
  dropsAt: string | null;
  teaser: { id: string; slot: Slot }[];
}
interface Catalog {
  cls: ClassId;
  gold: number;
  essence: number;
  now: string;
  collections: Drop[];
  items: ShopItem[];
}

/** "13d 04h 22m 09s" */
function countdown(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400),
    h = Math.floor((s % 86400) / 3600),
    m = Math.floor((s % 3600) / 60),
    sec = s % 60;
  const p = (n: number) => String(n).padStart(2, "0");
  return d > 0
    ? `${d}d ${p(h)}h ${p(m)}m ${p(sec)}s`
    : `${p(h)}h ${p(m)}m ${p(sec)}s`;
}
const dropDay = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "America/New_York",
  });

const COIN: Record<Currency, string> = { gold: "🪙", essence: "💠" };
const fmt = (n: number) => n.toLocaleString("en-US");

/** The collections on sale, in tab order, each with its own look for the showcase. */
const COLLECTIONS: {
  set: string;
  tab: string;
  stage: string;
  kicker: string;
}[] = [
  {
    set: "Final Fantasy",
    tab: "💎 Final Fantasy",
    stage: "shop-stage-ff",
    kicker: "The Crystal Emporium",
  },
  {
    set: "Transformers",
    tab: "🤖 Transformers",
    stage: "shop-stage-tf",
    kicker: "Cybertron Surplus",
  },
  {
    set: "Pokémon",
    tab: "⚡ Pokémon",
    stage: "shop-stage-pk",
    kicker: "The Trainer's Mart",
  },
];

/** The Crystal Emporium: cosmetics sold one piece at a time, for gold OR Essence. */
export function ShopClient() {
  const { hero, refresh } = useGame();
  const toast = useToast();
  const [cat, setCat] = useState<Catalog | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tryOn, setTryOn] = useState<Set<string> | null>(null);
  const [collection, setCollection] = useState(COLLECTIONS[0].set);
  const [fetchedAt, setFetchedAt] = useState(0);
  const [clock, setClock] = useState(0);
  const [view, setView] = useState<HeroView>("front");
  const [picked, setPicked] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Currency | null>(null);
  const [busy, setBusy] = useState(false);
  const [bought, setBought] = useState<{
    id: string;
    itemId: string;
    name: string;
  } | null>(null);
  /** the big preview: the whole set, or one piece */
  const [preview, setPreview] = useState<{
    title: string;
    ids: string[];
  } | null>(null);

  const load = useCallback(async () => {
    const r = await fetch("/api/shop", { cache: "no-store" }).catch(() => null);
    if (!r?.ok) return setErr("The merchant is away. Try again in a moment.");
    setCat((await r.json()) as Catalog);
    setFetchedAt(Date.now());
  }, []);
  useEffect(() => {
    let alive = true;
    fetch("/api/shop", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: Catalog) => {
        if (!alive) return;
        setCat(d);
        setFetchedAt(Date.now());
      })
      .catch(
        () => alive && setErr("The merchant is away. Try again in a moment."),
      );
    return () => {
      alive = false;
    };
  }, []);

  // countdown tick (server clock + time since we fetched it); reload the catalog when a collection drops
  const nextDrop = cat?.collections.find((c) => !c.live && c.dropsAt)?.dropsAt ?? null;
  const catNow = cat?.now ?? null;
  useEffect(() => {
    if (!nextDrop || !catNow) return;
    const at = new Date(nextDrop).getTime(), base = new Date(catNow).getTime();
    const t = setInterval(() => {
      const now = Date.now();
      setClock(now);
      if (base + (now - fetchedAt) >= at) void load();
    }, 1000);
    return () => clearInterval(t);
  }, [nextDrop, catNow, fetchedAt, load]);
  const serverNow = catNow ? new Date(catNow).getTime() + Math.max(0, (clock || fetchedAt) - fetchedAt) : 0;

  /** by default you try on the whole set, with your own class's weapon */
  const inSet = useMemo(
    () => cat?.items.filter((i) => i.set === collection) ?? [],
    [cat, collection],
  );
  const worn = useMemo(
    () => tryOn ?? new Set(inSet.filter((i) => i.forYou).map((i) => i.id)),
    [tryOn, inSet],
  );
  const previewGear = useMemo(() => {
    const g: EquippedTiers = { ...hero.gear };
    for (const it of inSet)
      if (worn.has(it.id) && it.forYou) g[it.slot] = `lasauge@${it.id}`;
    return g;
  }, [hero.gear, inSet, worn]);

  const gearWith = (ids: string[]) => {
    const g: EquippedTiers = { ...hero.gear };
    for (const it of cat?.items ?? [])
      if (ids.includes(it.id) && it.forYou) g[it.slot] = `lasauge@${it.id}`;
    return g;
  };

  const toggle = (id: string) => {
    const next = new Set(worn);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setTryOn(next);
    play("click");
  };

  async function buy(item: ShopItem, currency: Currency) {
    if (busy) return;
    setBusy(true);
    const r = await fetch("/api/shop/buy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: item.id, currency }),
    }).catch(() => null);
    const d = (await r?.json().catch(() => ({}))) as
      | { item?: { id: string }; error?: string }
      | undefined;
    setBusy(false);
    setConfirm(null);
    if (!r?.ok || !d?.item) {
      toast(d?.error ?? "Couldn't buy that. Try again.", "error");
      return;
    }
    play("levelUp");
    setPicked(null);
    setBought({ id: item.id, itemId: d.item.id, name: item.name });
    await Promise.all([load(), refresh()]);
  }

  async function wear(itemId: string) {
    const r = await fetch("/api/items/equip", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itemId }),
    }).catch(() => null);
    if (!r?.ok) return toast("Couldn't put it on. Try from your Bag.", "error");
    toast("Looking sharp! ✨", "success");
    setBought(null);
    await refresh();
  }

  if (err)
    return <p className="px-3 pt-10 text-center text-[#ffb3a8]">{err}</p>;
  if (!cat)
    return (
      <p className="px-3 pt-10 text-center font-pixel text-[#c9c3b6]">
        Unpacking the cart…
      </p>
    );

  const sel = cat.items.find((i) => i.id === picked) ?? null;
  const col = COLLECTIONS.find((c) => c.set === collection) ?? COLLECTIONS[0];
  const drop = cat.collections.find((c) => c.set === collection);
  const locked = !!drop && !drop.live;
  const teaserGear: EquippedTiers = { ...hero.gear };
  for (const t of drop?.teaser ?? []) teaserGear[t.slot] = `lasauge@${t.id}`;
  const armor = inSet.filter((i) => i.slot !== "weapon");
  const weapons = [...inSet.filter((i) => i.slot === "weapon")].sort(
    (a, b) => Number(b.forYou) - Number(a.forYou),
  );
  const ownedCount = inSet.filter((i) => i.owned).length;
  const forYou = inSet.filter((i) => i.forYou).map((i) => i.id);

  return (
    <div className="space-y-3 px-3 pb-8 pt-3 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start lg:gap-x-6 lg:space-y-0 lg:px-0">
      {/* the showcase: your hero wearing what you're trying on */}
      <section
        aria-label="Try-on preview"
        className={cn(
          "shop-stage relative overflow-hidden rounded-[10px] border-4 border-[#1d2224] shadow-[0_4px_0_#1d2224] lg:sticky lg:top-24",
          col.stage,
        )}
      >
        <div
          role="tablist"
          aria-label="Collections"
          className="relative z-[1] flex gap-1 overflow-x-auto bg-black/35 p-1.5"
        >
          {COLLECTIONS.map((c) => {
            const n = cat.items.filter((i) => i.set === c.set);
            const d = cat.collections.find((x) => x.set === c.set);
            return (
              <button
                key={c.set}
                type="button"
                role="tab"
                aria-selected={c.set === collection}
                onClick={() => {
                  setCollection(c.set);
                  setTryOn(null);
                  play("click");
                }}
                className={cn(
                  "btn-pixel shrink-0 grow px-2 py-1 font-pixel text-[12px]",
                  c.set === collection
                    ? "bg-k-yellow text-ink"
                    : "bg-night-700 text-white",
                )}
              >
                {c.tab}{" "}
                <span className="opacity-70">
                  {d && !d.live && d.dropsAt
                    ? `🔒 ${dropDay(d.dropsAt)}`
                    : `${n.filter((i) => i.owned).length}/${n.length}`}
                </span>
              </button>
            );
          })}
        </div>
        <div className="relative z-[1] flex items-start justify-between gap-2 px-3 pt-2.5">
          <div>
            <p className="font-pixel text-[11px] uppercase tracking-widest text-[#a8f4ff] drop-shadow-[0_1px_0_#000]">
              {col.kicker}
            </p>
            <h1 className="font-pixel text-[20px] leading-tight text-white drop-shadow-[0_2px_0_#000]">
              {collection} Collection
            </h1>
            <p className="text-[12px] text-[#e6e2ff] drop-shadow-[0_1px_0_#000]">
              {locked
                ? `Drops ${drop?.dropsAt ? dropDay(drop.dropsAt) : "soon"} · 12 pieces`
                : `${ownedCount}/${inSet.length} owned · sold one piece at a time`}
            </p>
          </div>
          <div className="shrink-0 space-y-1 text-right font-pixel text-[13px]">
            <p
              className="rounded bg-black/40 px-2 py-0.5 text-gold-300"
              title="Your gold"
            >
              🪙 {fmt(cat.gold)}
            </p>
            <p
              className="rounded bg-black/40 px-2 py-0.5 text-essence"
              title="Your Essence"
            >
              💠 {fmt(cat.essence)}
            </p>
          </div>
        </div>
        {locked ? (
          <div className="relative z-[1] px-3 pb-4 text-center">
            {/* a mystery silhouette of you wearing the coming set */}
            <div className="shop-silhouette mx-auto w-fit">
              <PaperDoll
                appearance={hero.appearance}
                cls={hero.cls}
                gear={teaserGear}
                scale={5}
                view="front"
                animate={false}
                label={`A mystery silhouette of the ${collection} set`}
              />
            </div>
            <p className="font-pixel text-[13px] uppercase tracking-widest text-white drop-shadow-[0_2px_0_#000]">
              Drops in
            </p>
            <p
              role="timer"
              aria-label={`${collection} drops in`}
              className="font-pixel text-[26px] leading-tight text-gold-300 drop-shadow-[0_2px_0_#000]"
            >
              {drop?.dropsAt
                ? countdown(new Date(drop.dropsAt).getTime() - serverNow)
                : "soon"}
            </p>
            <p className="mt-1 text-[12px] text-white drop-shadow-[0_1px_0_#000]">
              7 armor pieces + a weapon for every class. Start saving your 🪙
              and 💠!
            </p>
          </div>
        ) : (
          <>
            <div className="relative z-[1] flex justify-center pb-1 pt-1">
              <PaperDoll
                appearance={hero.appearance}
                cls={hero.cls}
                gear={previewGear}
                scale={5}
                view={view}
                label={`${hero.name} trying on the collection`}
              />
            </div>
            <div className="relative z-[1] px-3 pb-2">
              <button
                type="button"
                onClick={() => {
                  setPreview({ title: `${collection} Set`, ids: forYou });
                  play("click");
                }}
                className="btn-pixel block w-full bg-[#7fe3ff] py-2 font-pixel text-[15px] text-ink"
              >
                👁 Preview the full set on me
              </button>
            </div>
            <div className="relative z-[1] flex flex-wrap items-center justify-center gap-1.5 px-3 pb-3">
              <button
                type="button"
                className="btn-pixel bg-night-700 px-2.5 py-1 font-pixel text-[12px] text-white"
                onClick={() => setView(view === "front" ? "side" : "front")}
              >
                ↻ Turn
              </button>
              <button
                type="button"
                className="btn-pixel bg-night-700 px-2.5 py-1 font-pixel text-[12px] text-white"
                onClick={() => setTryOn(new Set(forYou))}
              >
                Try on all
              </button>
              <button
                type="button"
                className="btn-pixel bg-night-700 px-2.5 py-1 font-pixel text-[12px] text-white"
                onClick={() => setTryOn(new Set())}
              >
                Take all off
              </button>
            </div>
          </>
        )}
      </section>

      {!locked && (
        <div className="space-y-3">
          <ShopGrid
            title="Armor"
            items={armor}
            worn={worn}
            cat={cat}
            onPick={setPicked}
            onToggle={toggle}
          />
          <ShopGrid
            title="Weapons · one per class"
            items={weapons}
            worn={worn}
            cat={cat}
            onPick={setPicked}
            onToggle={toggle}
          />
          <p className="text-center text-[12px] text-[#9a9486]">
            Cosmetics don&apos;t change your stats. They&apos;re worn over your
            gear; switch them anytime from the ✨ Cosmetics tab in your{" "}
            <Link href="/bag" className="text-[#8fd3ff] underline">
              Bag
            </Link>
            .
          </p>
        </div>
      )}

      {/* piece details + buying */}
      <Modal
        open={!!sel}
        onClose={() => {
          setPicked(null);
          setConfirm(null);
        }}
        title={sel?.name ?? "Item"}
      >
        {sel && (
          <div className="space-y-3 p-3">
            <div className="flex items-start gap-3">
              <ItemIcon
                slot={sel.slot}
                tier="lasauge"
                cls={sel.cls ?? cat.cls}
                size={72}
                label={sel.name}
                uniqueId={sel.id}
              />
              <div className="min-w-0 flex-1">
                <p className="font-pixel text-[13px] text-[#a8f4ff]">
                  {SLOT_META[sel.slot].label}
                  {sel.cls
                    ? ` · ${CLASSES[sel.cls].icon} ${CLASSES[sel.cls].name} only`
                    : ""}
                </p>
                <p className="mt-1 text-[14px] italic text-[#e9e2d0]">
                  “{sel.lore}”
                </p>
                <p className="mt-1 text-[12px] text-[#c9c3b6]">
                  Cosmetic: no stat change.
                </p>
              </div>
            </div>
            {sel.forYou && (
              <button
                type="button"
                onClick={() => setPreview({ title: sel.name, ids: [sel.id] })}
                className="btn-pixel block w-full bg-night-700 py-1.5 font-pixel text-[13px] text-white"
              >
                👁 Preview on me
              </button>
            )}
            {sel.owned ? (
              <p className="rounded bg-[#2f7a3a] px-3 py-2 text-center font-pixel text-[14px] text-white">
                ✔ You own this
              </p>
            ) : !sel.forYou ? (
              <p className="rounded bg-black/30 px-3 py-2 text-center text-[13px] text-[#c9c3b6]">
                Only a {sel.cls && CLASSES[sel.cls].name} can wield this one.
                Look for your own class&apos;s weapon.
              </p>
            ) : confirm ? (
              <div className="space-y-2">
                <p className="text-center text-[14px]">
                  Buy <b className="text-gold-300">{sel.name}</b> for{" "}
                  <b>
                    {COIN[confirm]} {fmt(sel.price[confirm])}
                  </b>
                  ?
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirm(null)}
                    className="btn-pixel bg-night-700 py-2 font-pixel text-[14px] text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => buy(sel, confirm)}
                    className="btn-pixel bg-k-green py-2 font-pixel text-[14px] text-white disabled:opacity-60"
                  >
                    {busy ? "Buying…" : "Buy it!"}
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {(["gold", "essence"] as const).map((c) => {
                  const short = sel.price[c] - cat[c];
                  return (
                    <button
                      key={c}
                      type="button"
                      disabled={short > 0}
                      onClick={() => {
                        setConfirm(c);
                        play("click");
                      }}
                      className={cn(
                        "btn-pixel flex flex-col items-center py-2 font-pixel text-ink disabled:opacity-50",
                        c === "gold" ? "bg-k-yellow" : "bg-[#7fe3ff]",
                      )}
                    >
                      <span className="text-[16px]">
                        {COIN[c]} {fmt(sel.price[c])}
                      </span>
                      <span className="text-[11px]">
                        {short > 0
                          ? `need ${fmt(short)} more`
                          : `Pay with ${c === "gold" ? "gold" : "Essence"}`}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </Modal>

      {preview && (
        <SetPreview
          title={preview.title}
          appearance={hero.appearance}
          cls={hero.cls}
          withSet={gearWith(preview.ids)}
          without={hero.gear}
          onClose={() => setPreview(null)}
        />
      )}

      {/* purchase celebration */}
      <Modal
        open={!!bought}
        onClose={() => setBought(null)}
        title="It's yours!"
      >
        {bought && (
          <div className="space-y-3 p-3 text-center">
            <div className="pop-in mx-auto w-fit">
              <ItemIcon
                slot={
                  cat.items.find((i) => i.id === bought.id)?.slot ?? "chest"
                }
                tier="lasauge"
                cls={cat.cls}
                size={96}
                label={bought.name}
                uniqueId={bought.id}
              />
            </div>
            <p className="font-pixel text-[17px] text-gold-300">
              {bought.name}
            </p>
            <p className="text-[13px] text-[#c9c3b6]">
              It&apos;s in the ✨ Cosmetics tab of your Bag.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setBought(null)}
                className="btn-pixel bg-night-700 py-2 font-pixel text-[14px] text-white"
              >
                Keep shopping
              </button>
              <button
                type="button"
                onClick={() => wear(bought.itemId)}
                className="btn-pixel bg-k-yellow py-2 font-pixel text-[14px] text-ink"
              >
                Wear it now
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function ShopGrid({
  title,
  items,
  worn,
  cat,
  onPick,
  onToggle,
}: {
  title: string;
  items: ShopItem[];
  worn: Set<string>;
  cat: Catalog;
  onPick: (id: string) => void;
  onToggle: (id: string) => void;
}) {
  return (
    <section
      aria-label={title}
      className="rounded-[10px] border-4 border-[#1d2224] bg-[#2a2f31] p-2 shadow-[0_4px_0_#1d2224]"
    >
      <h2 className="px-1 pb-1.5 font-pixel text-[14px] text-[#a8f4ff]">
        {title}
      </h2>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {items.map((it) => (
          <li
            key={it.id}
            className={cn(
              "relative flex flex-col rounded-[8px] border-2 border-[#1d2224] bg-[#363c3f] p-2",
              !it.forYou && "opacity-60",
            )}
          >
            <button
              type="button"
              onClick={() => onPick(it.id)}
              aria-label={`${it.name}, ${fmt(it.price.gold)} gold or ${fmt(it.price.essence)} Essence${it.owned ? ", owned" : ""}`}
              className="flex flex-1 flex-col items-center gap-1 text-center"
            >
              <ItemIcon
                slot={it.slot}
                tier="lasauge"
                cls={it.cls ?? cat.cls}
                size={60}
                label={it.name}
                uniqueId={it.id}
              />
              <span className="font-pixel text-[12px] leading-tight text-white">
                {it.name}
              </span>
              <span className="text-[11px] text-[#9a9486]">
                {it.cls
                  ? `${CLASSES[it.cls].icon} ${CLASSES[it.cls].name}`
                  : SLOT_META[it.slot].label}
              </span>
              {it.owned ? (
                <span className="mt-auto rounded bg-[#2f7a3a] px-2 font-pixel text-[11px] text-white">
                  ✔ Owned
                </span>
              ) : (
                <span className="mt-auto flex flex-wrap justify-center gap-x-1.5 font-pixel text-[11px]">
                  <span
                    className={
                      cat.gold >= it.price.gold
                        ? "text-gold-300"
                        : "text-[#8a847a]"
                    }
                  >
                    🪙{fmt(it.price.gold)}
                  </span>
                  <span
                    className={
                      cat.essence >= it.price.essence
                        ? "text-essence"
                        : "text-[#8a847a]"
                    }
                  >
                    💠{fmt(it.price.essence)}
                  </span>
                </span>
              )}
            </button>
            {it.forYou && (
              <button
                type="button"
                onClick={() => onToggle(it.id)}
                aria-pressed={worn.has(it.id)}
                aria-label={`Try on ${it.name}`}
                className={cn(
                  "absolute right-1 top-1 rounded px-1 font-pixel text-[10px]",
                  worn.has(it.id)
                    ? "bg-[#a8f4ff] text-ink"
                    : "bg-black/40 text-[#c9c3b6]",
                )}
              >
                {worn.has(it.id) ? "👕 on" : "try"}
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

const ANGLES: {
  id: string;
  label: string;
  view: HeroView;
  poses?: PoseName[];
}[] = [
  { id: "front", label: "Front", view: "front" },
  { id: "side", label: "Side", view: "side" },
  { id: "back", label: "Back", view: "back" },
  {
    id: "attack",
    label: "⚔ Attack",
    view: "side",
    poses: ["attack0", "attack1", "attack2", "idle0"],
  },
  {
    id: "cast",
    label: "✨ Cast",
    view: "side",
    poses: ["cast0", "cast1", "cast1", "idle0"],
  },
];

/** Big "how would I look?" window: your own hero in the set, from every angle and in battle poses. */
function SetPreview({
  title,
  appearance,
  cls,
  withSet,
  without,
  onClose,
}: {
  title: string;
  appearance: Appearance;
  cls: ClassId;
  withSet: EquippedTiers;
  without: EquippedTiers;
  onClose: () => void;
}) {
  const [angle, setAngle] = useState(ANGLES[0]);
  const [on, setOn] = useState(true);
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (!angle.poses) return;
    const t = setInterval(() => setStep((n) => n + 1), 260);
    return () => clearInterval(t);
  }, [angle]);
  const pose = angle.poses ? angle.poses[step % angle.poses.length] : undefined;
  return (
    <Modal open onClose={onClose} title={`👁 ${title}`}>
      <div className="space-y-2 p-3">
        <div className="shop-stage relative flex justify-center overflow-hidden rounded-[8px] border-2 border-[#1d2224] py-2">
          <div className="relative z-[1]">
            <PaperDoll
              appearance={appearance}
              cls={cls}
              gear={on ? withSet : without}
              scale={4}
              view={angle.view}
              pose={pose}
              label={on ? `You wearing ${title}` : "You as you are now"}
            />
          </div>
        </div>
        <div
          role="tablist"
          aria-label="Angle"
          className="grid grid-cols-5 gap-1"
        >
          {ANGLES.map((a) => (
            <button
              key={a.id}
              type="button"
              role="tab"
              aria-selected={a.id === angle.id}
              onClick={() => {
                setAngle(a);
                setStep(0);
                play("click");
              }}
              className={cn(
                "btn-pixel px-0.5 py-1.5 font-pixel text-[11px]",
                a.id === angle.id
                  ? "bg-k-yellow text-ink"
                  : "bg-night-700 text-white",
              )}
            >
              {a.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          aria-pressed={!on}
          onClick={() => {
            setOn(!on);
            play("click");
          }}
          className="btn-pixel block w-full bg-night-700 py-1.5 font-pixel text-[13px] text-white"
        >
          {on ? "Compare: show me without it" : "Put it back on"}
        </button>
        <button
          type="button"
          onClick={onClose}
          className="btn-pixel block w-full bg-k-yellow py-2 font-pixel text-[14px] text-ink"
        >
          Done
        </button>
      </div>
    </Modal>
  );
}
