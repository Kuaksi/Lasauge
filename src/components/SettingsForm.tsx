"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { MAX_REBUTTALS, type ProviderId, type ProviderStatus, type Settings } from "@/lib/protocol";
import { PANEL_HEX, PANEL_LOOKS } from "./looks";
import { LASAUGE_LOOK, PixelFace, PixelPerson } from "./pixel";

type Props = { initial: Settings; panel: ProviderStatus[]; canSave: boolean; mock: boolean };

export default function SettingsForm({ initial, panel, canSave, mock }: Props) {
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
        <PixelFace look={LASAUGE_LOOK} size={34} />
        <h1 className="font-pixel text-xl font-bold">Settings</h1>
        <Link href="/" className="px-btn px-btn-plain ml-auto px-3 py-1 text-sm">
          ← Back to chat
        </Link>
      </header>

      {!canSave && (
        <p className="px-panel mb-4 p-3 text-sm text-[var(--gold)]">
          DATABASE_URL isn&apos;t set, so changes here can&apos;t be saved. Add a Postgres database in Vercel to save settings.
        </p>
      )}
      {mock && <p className="px-panel mb-4 p-3 text-sm text-[var(--muted)]">Mock mode is on: answers are fake and no API is called.</p>}

      <form onSubmit={save} className="flex flex-col gap-5">
        <section className="px-panel flex flex-col gap-4 p-4 sm:flex-row">
          <PixelPerson look={LASAUGE_LOOK} size={120} className="bob mx-auto shrink-0" />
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
                <PixelPerson look={PANEL_LOOKS[p.id]} size={52} />
                <div className="min-w-0 flex-1">
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={s.enabled.includes(p.id)} onChange={() => toggle(p.id)} className="size-4 accent-[var(--gold)]" />
                    <span className="font-pixel" style={{ color: PANEL_HEX[p.id] }}>{p.name}</span>
                    <span className={`ml-auto text-xs ${p.hasKey ? "text-[var(--green)]" : "text-[var(--muted)]"}`}>{p.hasKey ? "key set" : `needs ${p.keyVar}`}</span>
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
    </div>
  );
}
