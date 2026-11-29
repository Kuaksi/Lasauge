"use client";
import Link from "next/link";
import { useState } from "react";
import { Field, FormError, FormNotice } from "@/components/auth/AuthShell";
import { Button } from "@/components/ui";
import { authClient } from "@/lib/auth/client";

export function ResetForm({ token }: { token: string }) {
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const newPassword = String(form.get("password") ?? "");
    if (newPassword.length < 8) return setError("Password must be at least 8 characters.");
    if (newPassword !== String(form.get("confirm") ?? "")) return setError("Passwords don't match.");
    setBusy(true);
    setError(null);
    const { error } = await authClient.resetPassword({ newPassword, token });
    setBusy(false);
    if (error) return setError(error.message ?? "Reset failed. The link may have expired.");
    setDone(true);
  }
  if (done)
    return (
      <div className="space-y-4">
        <FormNotice message="Password updated. You can log in now." />
        <Link href="/login"><Button block>Log in</Button></Link>
      </div>
    );
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Field label="New password">
        <input className="input-pixel" name="password" type="password" autoComplete="new-password" minLength={8} required />
      </Field>
      <Field label="Confirm new password">
        <input className="input-pixel" name="confirm" type="password" autoComplete="new-password" minLength={8} required />
      </Field>
      <FormError message={error} />
      <Button type="submit" block disabled={busy}>Set new password</Button>
    </form>
  );
}
