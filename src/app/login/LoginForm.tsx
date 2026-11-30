"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { Field, FormError } from "@/components/auth/AuthShell";
import { Button } from "@/components/ui";
import { authClient } from "@/lib/auth/client";

/** The name is remembered on this device. */
export const SAVED_NAME_KEY = "lasauge:name";
function savedName(): string {
  try {
    return localStorage.getItem(SAVED_NAME_KEY) ?? "";
  } catch {
    return "";
  }
}

function safeNext(next?: string) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : null;
}

export function LoginForm({ next }: { next?: string }) {
  const router = useRouter();
  const saved = useSyncExternalStore(() => () => {}, savedName, () => "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [withEmail, setWithEmail] = useState(false);

  async function play(name: string) {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/name-login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name }) });
    const data = (await res.json().catch(() => ({}))) as { error?: string; isNew?: boolean; name?: string };
    setBusy(false);
    if (!res.ok) return setError(data.error ?? "Could not log in.");
    try {
      localStorage.setItem(SAVED_NAME_KEY, data.name ?? name);
    } catch {}
    router.push(safeNext(next) ?? (data.isNew ? "/create" : "/hub"));
    router.refresh();
  }

  async function onEmail(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    const { error } = await authClient.signIn.email({ email: String(form.get("email") ?? "").trim(), password: String(form.get("password") ?? "") });
    setBusy(false);
    if (error) return setError(error.message ?? "Login failed.");
    router.push(safeNext(next) ?? "/hub");
    router.refresh();
  }

  if (withEmail)
    return (
      <form onSubmit={onEmail} className="space-y-4">
        <Field label="Email">
          <input className="input-pixel" name="email" type="email" autoComplete="email" required />
        </Field>
        <Field label="Password">
          <input className="input-pixel" name="password" type="password" autoComplete="current-password" required />
        </Field>
        <FormError message={error} />
        <Button type="submit" block size="lg" disabled={busy}>{busy ? "Entering…" : "Log In"}</Button>
        <p className="text-center text-[14px]">
          <button type="button" className="text-gold-300 underline" onClick={() => setWithEmail(false)}>← Back to name login</button>
          {" · "}
          <Link className="text-gold-300 underline" href="/forgot-password">Forgot password?</Link>
        </p>
      </form>
    );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        play(String(new FormData(e.currentTarget).get("name") ?? ""));
      }}
      className="space-y-4"
    >
      {saved && (
        <>
          <Button type="button" block size="lg" disabled={busy} onClick={() => play(saved)}>
            {busy ? "Entering…" : `▶ Continue as ${saved}`}
          </Button>
          <p className="text-center font-pixel text-[12px] text-[#9aa7ab]">— or play as someone else —</p>
        </>
      )}
      <Field label="Your name" hint="This is also your hero's name. Use the same name on any device to keep playing the same hero.">
        <input key={saved} className="input-pixel" name="name" defaultValue={saved ? "" : undefined} autoComplete="nickname" maxLength={16} placeholder="e.g. Alex" required />
      </Field>
      <FormError message={error} />
      <Button type="submit" block size={saved ? "md" : "lg"} variant={saved ? "dark" : undefined} disabled={busy}>
        {busy ? "Entering…" : "Play"}
      </Button>
      <p className="text-center text-[13px] text-[#c9d1d4]">
        By playing you accept the <Link className="text-gold-300 underline" href="/terms" target="_blank">Terms</Link>.{" "}
        <button type="button" className="text-gold-300 underline" onClick={() => setWithEmail(true)}>Old email account?</button>
      </p>
    </form>
  );
}
