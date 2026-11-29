"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Field, FormError } from "@/components/auth/AuthShell";
import { Button } from "@/components/ui";
import { authClient } from "@/lib/auth/client";

export function SignupForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    const confirm = String(form.get("confirm") ?? "");
    const acceptTerms = form.get("terms") === "on";
    if (password.length < 8) return setError("Password must be at least 8 characters.");
    if (password !== confirm) return setError("Passwords don't match.");
    if (!acceptTerms) return setError("Please accept the Terms.");
    setBusy(true);
    setError(null);
    const { error } = await authClient.signUp.email({
      email,
      password,
      name: email.split("@")[0].slice(0, 32) || "adventurer",
      callbackURL: "/hub?verified=1",
      // checked server-side by an auth hook
      ...({ acceptTerms: true } as Record<string, unknown>),
    });
    setBusy(false);
    if (error) return setError(error.message ?? "Sign up failed.");
    router.push("/create");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <Field label="Email">
        <input className="input-pixel" name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label="Password" hint="At least 8 characters. Common passwords are rejected.">
        <input className="input-pixel" name="password" type="password" autoComplete="new-password" minLength={8} required />
      </Field>
      <Field label="Confirm password">
        <input className="input-pixel" name="confirm" type="password" autoComplete="new-password" minLength={8} required />
      </Field>
      <label className="flex items-start gap-3 text-[14px]">
        <input name="terms" type="checkbox" className="mt-1 h-5 w-5 accent-[#f2c94c]" required />
        <span>
          I accept the <Link className="text-gold-300 underline" href="/terms" target="_blank">Terms</Link>.
        </span>
      </label>
      <FormError message={error} />
      <Button type="submit" block size="lg" disabled={busy}>
        {busy ? "Creating…" : "Create Account"}
      </Button>
    </form>
  );
}
