"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LASAUGE_LOOK, PixelPerson } from "@/components/pixel";

export default function Login() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [remember, setRemember] = useState(true);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password, remember }),
    }).catch(() => null);
    setBusy(false);
    if (res?.ok) {
      router.replace("/");
      router.refresh();
    } else {
      setError((await res?.json().catch(() => null))?.error ?? "Couldn't reach the server.");
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center px-4">
      <PixelPerson look={LASAUGE_LOOK} size={140} className="bob" title="Lasauge" />
      <h1 className="font-pixel mt-3 text-3xl font-bold text-[var(--gold)]">Lasauge</h1>
      <p className="mt-1 text-center text-sm text-[var(--muted)]">Your own AI, backed by a whole team of AIs.</p>
      <form onSubmit={submit} className="px-panel mt-6 flex w-full flex-col gap-3 p-4">
        <label className="font-pixel text-sm" htmlFor="pw">Password</label>
        <input
          id="pw"
          type="password"
          autoFocus
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="px-input px-3 py-2"
        />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="size-4 accent-[var(--gold)]" />
          Remember this device
        </label>
        {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
        <button disabled={busy || !password} className="px-btn px-btn-gold px-4 py-2 text-base font-bold">
          {busy ? "Checking…" : "Come in"}
        </button>
      </form>
    </main>
  );
}
