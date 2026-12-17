"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ART_KEYS, DEFAULT_IMAGE_MODEL, MAX_REBUTTALS, PROVIDER_INFO, type ArtKey, type ProviderId, type ProviderStatus, type Settings } from "@/lib/protocol";
import { Body, Face, Working } from "./Character";
import { PANEL_HEX, PANEL_LOOKS } from "./looks";
import { LASAUGE_LOOK } from "./pixel";

type Props = { initial: Settings; panel: ProviderStatus[]; canSave: boolean; mock: boolean; canDraw: boolean; defaultPassword: boolean };

export default function SettingsForm({ initial, panel, canSave, mock, canDraw, defaultPassword }: Props) {
  const router = useRouter();
  const [s, setS] = useState<Settings>(initial);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => {
    setS((cur) => ({ ...cur, [k]: v }));
    setMsg(null);
  };
  const toggle = (id: ProviderId) =>
    set("enabled", s.enabled.includes(id) ? s.enabled.filter((x) => x !== id) : [...s.enabled, id]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(s),
    }).catch(() => null);
    setSaving(false);
    if (res?.status === 401) return router.replace("/login");
    const body = await res?.json().catch(() => null);
    if (res?.ok) {
      setS(body.settings);
      setMsg({ ok: true, text: "Saved. Your next question uses these settings." });
      router.refresh();
    } else {
      setMsg({ ok: false, text: body?.error ?? "Couldn't reach the server." });
    }
  }

  const label = "font-pixel mb-1 block text-[var(--gold)]";
  const hint = "mt-1 text-sm text-[var(--muted)]";

  return (
    <div className="mx-auto min-h-dvh max-w-3xl px-4 pb-16">
      <header className="flex items-center gap-3 py-4">
        <Face art={s.art} k="lasauge" look={LASAUGE_LOOK} size={34} />
        <h1 className="font-pixel text-xl font-bold">Settings</h1>
        <Link href="/" className="px-btn px-btn-plain ml-auto px-3 py-1 text-sm">
          ← Back to chat
        </Link>
      </header>

      {!canSave && (
        <p className="px-panel mb-4 p-3 text-sm text-[var(--gold)]">
          DATABASE_URL isn&apos;t set, so changes here can&apos;t be saved. Add a Postgres database to save settings.
        </p>
      )}
      {mock && <p className="px-panel mb-4 p-3 text-sm text-[var(--muted)]">Mock mode is on: answers are fake and no API is called.</p>}

      <form onSubmit={save} className="flex flex-col gap-5">
        <section className="px-panel flex flex-col gap-4 p-4 sm:flex-row">
          <Body art={s.art} k="lasauge" look={LASAUGE_LOOK} size={120} className="bob mx-auto shrink-0" />
          <div className="flex-1">
            <label className={label} htmlFor="name">Name</label>
            <input id="name" value={s.name} maxLength={40} onChange={(e) => set("name", e.target.value)} className="px-input w-full px-3 py-2" />
            <label className={`${label} mt-4`} htmlFor="personality">Personality and style</label>
            <textarea
              id="personality"
              rows={4}
              maxLength={4000}
              value={s.personality}
              onChange={(e) => set("personality", e.target.value)}
              placeholder="e.g. Friendly and funny, talks like a hotel concierge, answers in Spanish, keeps it short."
              className="px-input w-full px-3 py-2"
            />
          </div>
        </section>

        <section className="px-panel p-4">
          <label className={label} htmlFor="rules">Your rules</label>
          <textarea
            id="rules"
            rows={7}
            maxLength={8000}
            value={s.rules}
            onChange={(e) => set("rules", e.target.value)}
            placeholder={"One rule per line, e.g.\nNever talk about politics.\nAlways give sources for numbers.\nNo swearing."}
            className="px-input w-full px-3 py-2 font-mono text-sm"
          />
          <p className={hint}>
            Every AI on the team and the final answer follow these. Leave it empty for no extra rules: {s.name || "Lasauge"} adds none of its own.
            Each AI company&apos;s own usage policy still applies to its model, so some models may decline some requests. Turn off any you don&apos;t want below.
          </p>
        </section>

        <section className="px-panel p-4">
          <p className={label}>The team</p>
          <p className={hint}>Pick who answers and debates. A model needs its API key set in Vercel to join. Leave the model id empty to use the default.</p>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {panel.map((p) => (
              <li key={p.id} className="flex items-center gap-3 rounded-md border-[3px] border-[var(--line)] bg-[var(--panel-2)] p-2">
                <Body art={s.art} k={p.id} look={PANEL_LOOKS[p.id]} size={52} />
                <div className="min-w-0 flex-1">
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={s.enabled.includes(p.id)} onChange={() => toggle(p.id)} className="size-4 accent-[var(--gold)]" />
                    <span className="font-pixel" style={{ color: PANEL_HEX[p.id] }}>{p.name}</span>
                    <span className={`ml-auto text-xs ${p.hasKey ? "text-[var(--green)]" : "text-[var(--muted)]"}`}>{p.login ? "signed in (login)" : p.hasKey ? "key set" : `needs ${p.keyVar}`}</span>
                  </label>
                  <input
                    aria-label={`${p.name} model id`}
                    value={s.models[p.id] ?? ""}
                    placeholder={p.defaultModel}
                    maxLength={120}
                    onChange={(e) => set("models", { ...s.models, [p.id]: e.target.value })}
                    className="px-input mt-1.5 w-full px-2 py-1 font-mono text-xs"
                  />
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="px-panel p-4">
          <p className={label}>Art by Gemini</p>
          <p className={hint}>
            Redraw any character with Gemini. Describe the look, or leave it empty for a fresh take. You can also just ask {s.name || "Lasauge"} in the chat, like
            &quot;give yourself a wizard hat&quot;. {!canDraw && "Needs GOOGLE_GENERATIVE_AI_API_KEY (the Gemini login can't draw pictures)."}
          </p>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {ART_KEYS.map((k) => (
              <ArtRow key={k} k={k} art={s.art} disabled={!canDraw || !canSave} onChange={(art) => setS((cur) => ({ ...cur, art }))} />
            ))}
          </ul>
          <label className={`${label} mt-4`} htmlFor="imageModel">Gemini image model</label>
          <input
            id="imageModel"
            value={s.imageModel}
            placeholder={DEFAULT_IMAGE_MODEL}
            maxLength={120}
            onChange={(e) => set("imageModel", e.target.value)}
            className="px-input w-full px-2 py-1 font-mono text-sm sm:w-80"
          />
        </section>

        <section className="px-panel grid gap-4 p-4 sm:grid-cols-3">
          <div>
            <label className={label} htmlFor="writer">Who writes the final answer</label>
            <select id="writer" value={s.writer} onChange={(e) => set("writer", e.target.value as ProviderId)} className="px-input w-full px-2 py-2">
              {panel.map((p) => (
                <option key={p.id} value={p.id}>{p.name}{p.hasKey ? "" : " (no key)"}</option>
              ))}
            </select>
          </div>
          <div>
            <p className={label}>Default debate rounds</p>
            <div className="flex gap-1">
              {Array.from({ length: MAX_REBUTTALS + 1 }, (_, n) => (
                <button key={n} type="button" aria-pressed={s.rebuttals === n} onClick={() => set("rebuttals", n)} className={`px-btn min-w-9 px-2 py-1 ${s.rebuttals === n ? "px-btn-gold" : "px-btn-plain"}`}>
                  {n}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className={label}>Web search</p>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={s.webSearch} onChange={(e) => set("webSearch", e.target.checked)} className="size-4 accent-[var(--gold)]" />
              On by default
            </label>
            <p className="mt-1 text-xs text-[var(--muted)]">Uses Claude, ChatGPT or Gemini&apos;s built-in search, whichever has a key.</p>
          </div>
        </section>

        <div className="flex items-center gap-3">
          <button disabled={saving || !canSave} className="px-btn px-btn-gold px-6 py-2 text-base font-bold">
            {saving ? "Saving…" : "Save"}
          </button>
          {msg && <p role="status" className={msg.ok ? "text-[var(--green)]" : "text-red-300"}>{msg.text}</p>}
        </div>
      </form>

      <PasswordForm canSave={canSave} isDefault={defaultPassword} />
    </div>
  );
}

function PasswordForm({ canSave, isDefault }: { canSave: boolean; isDefault: boolean }) {
  const router = useRouter();
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function change(e: React.FormEvent) {
    e.preventDefault();
    if (next !== again) return setMsg({ ok: false, text: "The two new passwords don't match." });
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ current: cur, next }),
    }).catch(() => null);
    const body = await res?.json().catch(() => null);
    setBusy(false);
    if (res?.ok) {
      setCur("");
      setNext("");
      setAgain("");
      setMsg({ ok: true, text: "Password changed. Other devices are logged out; this one stays in." });
      router.refresh();
    } else {
      setMsg({ ok: false, text: body?.error ?? "Couldn't reach the server." });
    }
  }

  const field = "px-input w-full px-3 py-2";
  return (
    <form id="password" onSubmit={change} className="px-panel mt-5 flex flex-col gap-3 p-4">
      <h2 className="font-pixel text-[var(--gold)]">Password</h2>
      {isDefault && <p className="text-sm text-[var(--gold)]">You&apos;re still using the default password, 123. Anyone who guesses it gets in.</p>}
      <label className="text-sm">
        Current password
        <input type="password" autoComplete="current-password" required value={cur} onChange={(e) => setCur(e.target.value)} className={field} />
      </label>
      <label className="text-sm">
        New password
        <input type="password" autoComplete="new-password" required minLength={3} maxLength={200} value={next} onChange={(e) => setNext(e.target.value)} className={field} />
      </label>
      <label className="text-sm">
        New password again
        <input type="password" autoComplete="new-password" required value={again} onChange={(e) => setAgain(e.target.value)} className={field} />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button disabled={busy || !canSave} className="px-btn px-btn-gold px-5 py-2 font-bold">
          {busy ? "Changing…" : "Change password"}
        </button>
        {msg && <p role="status" className={msg.ok ? "text-[var(--green)]" : "text-red-300"}>{msg.text}</p>}
      </div>
    </form>
  );
}

function artName(k: ArtKey): string {
  if (k === "lasauge") return "Lasauge";
  if (k === "lasauge-working") return "Lasauge at work";
  return PROVIDER_INFO[k as ProviderId].name;
}

function ArtRow({ k, art, disabled, onChange }: { k: ArtKey; art: Settings["art"]; disabled: boolean; onChange: (art: Settings["art"]) => void }) {
  const [desc, setDesc] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const look = k === "lasauge" || k === "lasauge-working" ? LASAUGE_LOOK : PANEL_LOOKS[k as ProviderId];

  async function redraw() {
    setBusy(true);
    setErr("");
    const res = await fetch(`/api/art/${k}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ description: desc }) }).catch(() => null);
    const body = await res?.json().catch(() => null);
    setBusy(false);
    if (res?.ok) onChange({ ...art, [k]: body.version });
    else setErr(body?.error ?? "Couldn't reach the server.");
  }

  async function reset() {
    const res = await fetch(`/api/art/${k}`, { method: "DELETE" }).catch(() => null);
    if (res?.ok) {
      const next = { ...art };
      delete next[k];
      onChange(next);
    }
  }

  return (
    <li className="flex gap-3 rounded-md border-[3px] border-[var(--line)] bg-[var(--panel-2)] p-2">
      <div className="flex w-[90px] shrink-0 items-center justify-center">
        {k === "lasauge-working" ? <Working art={art} look={look} size={90} label="Lasauge at work" /> : <Body art={art} k={k} look={look} size={64} />}
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-pixel text-sm">{artName(k)}</p>
        <input
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
          placeholder="Describe the look…"
          maxLength={1000}
          aria-label={`Describe ${artName(k)}`}
          className="px-input mt-1 w-full px-2 py-1 text-sm"
        />
        <div className="mt-1.5 flex gap-1.5">
          <button type="button" disabled={disabled || busy} onClick={redraw} className="px-btn px-btn-green px-2 py-0.5 text-xs">
            {busy ? "Drawing…" : "Draw with Gemini"}
          </button>
          {art[k] && (
            <button type="button" disabled={busy} onClick={reset} className="px-btn px-btn-plain px-2 py-0.5 text-xs">
              Reset
            </button>
          )}
        </div>
        {err && <p className="mt-1 text-xs text-red-300">{err}</p>}
      </div>
    </li>
  );
}
