"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Field, FormError } from "@/components/auth/AuthShell";
import { Button } from "@/components/ui";
import { authClient } from "@/lib/auth/client";

export function LoginForm({ next }: { next?: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    const { error } = await authClient.signIn.email({
      email: String(form.get("email") ?? "").trim(),
      password: String(form.get("password") ?? ""),
    });
    setBusy(false);
    if (error) return setError(error.message ?? "Login failed.");
    router.push(next && next.startsWith("/") && !next.startsWith("//") ? next : "/hub");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Field label="Email">
        <input className="input-pixel" name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label="Password">
        <input className="input-pixel" name="password" type="password" autoComplete="current-password" required />
      </Field>
      <FormError message={error} />
      <Button type="submit" block size="lg" disabled={busy}>
        {busy ? "Entering…" : "Log In"}
      </Button>
      <p className="text-center text-[14px]">
        <Link className="text-gold-300 underline" href="/forgot-password">Forgot password?</Link>
      </p>
    </form>
  );
}
